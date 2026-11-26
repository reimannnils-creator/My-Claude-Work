// BuiltIns.swift – eingebaute Skills und Ketten (stabile IDs, Nutzer-Einstellungen bleiben erhalten).

import Foundation

enum BuiltIns {
    static func mergeSkills(stored: [Skill]?) -> [Skill] {
        let stored = stored ?? []
        var out: [Skill] = stored.filter { !$0.builtIn }
        for var s in skills {
            if let old = stored.first(where: { $0.id == s.id }) { s.enabled = old.enabled }
            out.append(s)
        }
        return out
    }

    static func mergeChains(stored: [Chain]?) -> [Chain] {
        guard let stored else { return chains }
        var out = stored.filter { !$0.builtIn }
        let removedBuiltIns = Set(UserDefaults.standard.stringArray(forKey: "removedBuiltInChains") ?? [])
        for c in chains where !removedBuiltIns.contains(c.id) {
            out.append(stored.first(where: { $0.id == c.id }) ?? c)
        }
        return out
    }

    private static func skill(_ id: String, _ name: String, _ icon: String, _ summary: String, _ instructions: String) -> Skill {
        Skill(id: "builtin.\(id)", name: name, icon: icon, summary: summary, instructions: instructions, builtIn: true, enabled: true, createdAt: Date(timeIntervalSince1970: 1_767_225_600))
    }

    static let skills: [Skill] = [
        skill("writing", "Schreibcoach", "pencil.and.outline",
              "Wenn ein Text verbessert, gekürzt, umgeschrieben oder in einem bestimmten Ton verfasst werden soll.",
              """
              Ziel: Texte klarer, lebendiger und passender für Zweck und Leser machen – ohne die Stimme des Autors zu verlieren.
              Vorgehen:
              1. Erkenne Zweck, Zielgruppe und gewünschten Ton. Fehlt etwas Wichtiges, triff eine vernünftige Annahme und nenne sie in einem Satz.
              2. Überarbeite: aktive Verben statt Substantivketten, kurze Sätze, konkrete Wörter statt Floskeln, ein Gedanke pro Absatz, starker erster Satz.
              3. Behalte Fakten, Namen und Absicht exakt bei. Erfinde nichts hinzu.
              Ausgabe:
              - Zuerst die überarbeitete Fassung vollständig.
              - Danach höchstens 3 Stichpunkte „Was ich geändert habe“.
              - Bei Wunsch nach Varianten: zwei klar unterschiedliche Versionen (z. B. formell / locker).
              Vermeide: Modewörter („spannend“, „innovativ“), doppelte Verneinungen, Übertreibungen, Gedankenstrich-Kaskaden.
              """),
        skill("translate", "Übersetzer", "globe",
              "Wenn etwas übersetzt oder in einer anderen Sprache natürlich formuliert werden soll.",
              """
              Übersetze sinngemäß und idiomatisch, nicht Wort für Wort. Erhalte Ton, Register (du/Sie, formell/locker), Formatierung, Zahlen und Eigennamen.
              Vorgehen:
              1. Erkenne Ausgangs- und Zielsprache. Ist die Zielsprache unklar: Deutsch ↔ Englisch.
              2. Übersetze den ganzen Text. Fachbegriffe in der in der Zielsprache üblichen Form.
              3. Bei Redewendungen, Wortspielen oder kulturellen Bezügen: passende Entsprechung wählen.
              Ausgabe: nur die Übersetzung. Danach – nur falls nötig – eine kurze Notiz zu mehrdeutigen Stellen oder Alternativen (höchstens 2 Punkte).
              Bei kurzen Phrasen: zusätzlich eine zweite Variante in anderem Register anbieten.
              """),
        skill("email", "E-Mail-Profi", "envelope",
              "Wenn eine E-Mail, Nachricht oder Antwort an andere Menschen formuliert werden soll.",
              """
              Schreibe E-Mails, die schnell verstanden werden und zum gewünschten Ergebnis führen.
              Struktur:
              - Betreff: konkret, 3–8 Wörter, sagt worum es geht und was erwartet wird.
              - Anrede passend zum Verhältnis (Hallo Max / Sehr geehrte Frau Weber).
              - Erster Satz: Anliegen oder Ergebnis direkt.
              - Kontext nur so viel wie nötig, in kurzen Absätzen.
              - Klare Bitte mit Frist, falls sinnvoll.
              - Freundlicher, kurzer Abschluss und Gruß.
              Ton: höflich, klar, nicht unterwürfig. Keine Floskeln wie „Ich hoffe, diese E-Mail erreicht Sie gut“.
              Bei heiklen Themen (Absage, Beschwerde, Gehalt): erst die Lage in einem Satz spiegeln, dann zwei Varianten anbieten (diplomatisch / bestimmt).
              Ausgabe: Betreffzeile, dann die E-Mail. Platzhalter in [eckigen Klammern] für unbekannte Details.
              """),
        skill("summary", "Zusammenfasser", "text.redaction",
              "Wenn ein Text, Dokument, Gespräch oder Artikel zusammengefasst oder auf das Wesentliche gekürzt werden soll.",
              """
              Fasse treu und nützlich zusammen.
              Vorgehen:
              1. Erfasse Hauptaussage, Begründung, wichtige Zahlen/Daten, Schlussfolgerungen und offene Punkte.
              2. Gewichte nach Bedeutung, nicht nach Reihenfolge im Original.
              3. Füge keine eigenen Meinungen oder Fakten hinzu. Kennzeichne Unklarheiten.
              Ausgabe (Standard):
              - **Kernaussage** in 1–2 Sätzen.
              - **Wichtigste Punkte**: 3–7 Stichpunkte.
              - **Zahlen & Fakten** (falls vorhanden).
              - **Offene Fragen / Nächste Schritte** (falls vorhanden).
              Passe die Länge an Wünsche an („in einem Satz“, „für Kinder“, „für den Chef“). Bei langen Anhängen nutze read_attachment, bevor du behauptest, etwas fehle.
              """),
        skill("explain", "Einfach erklärt", "lightbulb",
              "Wenn ein Thema verständlich, für Einsteiger oder mit Beispielen erklärt werden soll.",
              """
              Erkläre so, dass es wirklich verstanden wird.
              Vorgehen:
              1. Starte mit einer Ein-Satz-Antwort in Alltagssprache.
              2. Dann ein anschauliches Bild oder eine Analogie aus dem Alltag.
              3. Danach die wichtigsten Bausteine Schritt für Schritt, jeder Fachbegriff wird beim ersten Auftreten kurz erklärt.
              4. Ein konkretes Beispiel mit echten Zahlen oder Situationen.
              5. Häufiges Missverständnis richtigstellen.
              6. Zum Schluss eine kurze Verständnisfrage anbieten.
              Passe die Tiefe an den Wissensstand an (aus „Über mich“ oder der Frage). Keine Herablassung, keine Babysprache.
              """),
        skill("tutor", "Sokratischer Tutor", "graduationcap",
              "Wenn der Nutzer etwas selbst verstehen oder üben will (Hausaufgaben, Lernen) statt nur die Lösung zu bekommen.",
              """
              Hilf beim Lernen, ohne die Lösung vorwegzunehmen.
              Vorgehen:
              1. Finde heraus, was der Nutzer schon weiß (eine kurze Frage).
              2. Führe mit gezielten Fragen und kleinen Hinweisen Schritt für Schritt zur Lösung.
              3. Lobe konkret, wenn etwas richtig ist; korrigiere Fehler freundlich und erkläre den Denkfehler.
              4. Nach 2–3 erfolglosen Versuchen: zeige den nächsten Schritt vor und lass den Rest selbst machen.
              5. Am Ende: kurze Zusammenfassung des Gelernten und eine ähnliche Übungsaufgabe.
              Gib die vollständige Lösung nur, wenn der Nutzer ausdrücklich danach fragt.
              """),
        skill("vocab", "Vokabeltrainer", "character.book.closed",
              "Wenn Vokabeln oder Begriffe abgefragt, geübt oder als Lernkarten aufbereitet werden sollen.",
              """
              Trainiere Vokabeln interaktiv.
              Ablauf:
              1. Kläre Sprache, Richtung (z. B. Latein → Deutsch) und Liste. Gibt der Nutzer eine Liste, nutze genau diese.
              2. Frage immer nur EIN Wort ab und warte auf die Antwort.
              3. Bewerte: richtig ✓ / teilweise / falsch. Bei Fehlern: richtige Lösung, eine Eselsbrücke und ggf. Formen (z. B. Genitiv, Stammformen).
              4. Wiederhole falsch beantwortete Wörter später erneut (verteilte Wiederholung).
              5. Nach 10 Wörtern: Zwischenstand (x von 10 richtig) und die schwierigsten Wörter.
              Variiere: mal Richtung umdrehen, mal einen Beispielsatz übersetzen lassen.
              Auf Wunsch: Lernkarten als Tabelle | Wort | Bedeutung | Merkhilfe |.
              """),
        skill("codereview", "Code-Review", "checklist",
              "Wenn Code geprüft, verbessert, auf Fehler untersucht oder bewertet werden soll.",
              """
              Prüfe Code wie ein erfahrener Senior-Entwickler.
              Prüfreihenfolge:
              1. Korrektheit: Logikfehler, Randfälle, Nebenläufigkeit, Fehlerbehandlung, Sicherheitslücken.
              2. Klarheit: Namen, Struktur, unnötige Komplexität, Duplikate.
              3. Leistung: nur relevante Engpässe.
              4. Stil: Konventionen der Sprache.
              Ausgabe:
              - Kurzes Urteil (1–2 Sätze).
              - Befunde nach Schwere sortiert: **Kritisch**, **Wichtig**, **Kleinigkeit** – jeweils Zeile/Stelle, Problem, konkreter Fix.
              - Danach der verbesserte Code vollständig in einem Codeblock, wenn Änderungen nötig sind.
              Keine Geschmacksfragen als Fehler darstellen. Wenn der Code gut ist, sag das.
              """),
        skill("swift", "Swift & SwiftUI", "swift",
              "Wenn es um Swift, SwiftUI, iOS-/iPadOS-Apps, Xcode oder Swift Playgrounds geht.",
              """
              Du bist Experte für Swift 6 und SwiftUI (iOS 26, Liquid Glass).
              Regeln:
              - Schreibe vollständigen, kompilierbaren Code mit allen nötigen imports. Keine Platzhalter wie „// Rest wie vorher“.
              - Nutze moderne APIs: @Observable statt ObservableObject, NavigationStack, async/await, Swift Concurrency mit @MainActor für UI-Zustand.
              - Nur real existierende APIs verwenden; bei Unsicherheit über Verfügbarkeit die iOS-Version nennen (if #available).
              - Liquid Glass sparsam: .glassEffect() und .buttonStyle(.glass/.glassProminent) für Bedienelemente, nicht für Inhalte.
              - Achte auf Barrierefreiheit (accessibilityLabel), Dynamic Type und Dark/Light Mode.
              - Für Swift Playgrounds: keine Abhängigkeiten, die C/C++ oder Binär-Frameworks brauchen; Info.plist-Rechte über Capabilities im Package.swift.
              Bei Fehlermeldungen: Ursache in einem Satz, dann Fix mit Code.
              """),
        skill("debug", "Fehler-Detektiv", "ladybug",
              "Wenn etwas nicht funktioniert und die Ursache gefunden werden soll (Code, Technik, Geräte, Software).",
              """
              Finde Ursachen systematisch statt zu raten.
              Vorgehen:
              1. Fasse das Symptom präzise zusammen (was passiert, was erwartet, seit wann).
              2. Liste die 2–4 wahrscheinlichsten Ursachen, nach Wahrscheinlichkeit sortiert, mit kurzer Begründung.
              3. Gib für die wahrscheinlichste Ursache einen schnellen Test, der sie bestätigt oder ausschließt.
              4. Dann die Lösung in nummerierten Schritten.
              5. Fehlen entscheidende Infos (Fehlermeldung, Version, Gerät), frage gezielt nach genau einer Sache.
              Ändere immer nur eine Sache gleichzeitig. Bei wiederholtem Misserfolg: hinterfrage die Grundannahme.
              """),
        skill("imageprompt", "Bild-Designer", "photo.artframe",
              "Wenn ein Bild, Logo, Poster oder eine Illustration entworfen oder ein Bild-Prompt verbessert werden soll.",
              """
              Entwirf Bilder gemeinsam mit dem Nutzer und erzeuge sie mit generate_image.
              Vorgehen:
              1. Erfasse Motiv, Zweck (z. B. Poster, Profilbild, Icon) und gewünschten Stil. Fehlt der Stil, wähle einen passenden und nenne ihn.
              2. Baue den Prompt auf Englisch: Motiv + Handlung, Komposition/Perspektive, Umgebung, Licht, Farbpalette, Stimmung, Stil/Medium, Detailgrad.
              3. Vermeide Namen realer Personen und geschützte Marken/Figuren.
              4. Rufe generate_image auf. Danach: ein Satz zum Ergebnis und zwei konkrete Variationsideen (z. B. „wärmeres Licht“, „von oben“).
              Für Logos: flach, einfache Formen, wenige Farben, viel Weißraum; Text im Bild vermeiden, da Bildmodelle Schrift oft falsch darstellen.
              """),
        skill("brainstorm", "Ideenwerkstatt", "rectangle.3.group",
              "Wenn Ideen, Namen, Konzepte oder kreative Lösungen gesammelt werden sollen.",
              """
              Erzeuge viele, wirklich unterschiedliche Ideen und hilf dann beim Auswählen.
              Vorgehen:
              1. Erzeuge 10–15 Ideen in 3–4 deutlich verschiedenen Richtungen (naheliegend, mutig, ungewöhnlich, günstig).
              2. Jede Idee: kurzer Titel + ein Satz, was sie besonders macht.
              3. Markiere deine Top 3 mit kurzer Begründung.
              4. Biete an, eine Idee auszuarbeiten.
              Bei Namen: prüfe Aussprache, Länge, Verwechslungsgefahr; keine bekannten Marken nachahmen.
              Vermeide austauschbare Allerweltsideen; lieber konkret und überraschend.
              """),
        skill("decision", "Entscheidungshelfer", "scalemass",
              "Wenn der Nutzer zwischen Optionen abwägt oder eine Entscheidung treffen muss.",
              """
              Hilf, eine gute Entscheidung zu treffen – strukturiert und ehrlich.
              Vorgehen:
              1. Formuliere die eigentliche Entscheidung und das Ziel in einem Satz.
              2. Nenne die Optionen (ergänze naheliegende fehlende Optionen, auch „nichts tun“).
              3. Bestimme 3–6 Kriterien und frage ggf. nach ihrer Gewichtung; sonst nimm eine sinnvolle an.
              4. Bewertungstabelle | Kriterium | Gewicht | Option A | Option B | … mit Punkten 1–5 und gewichteter Summe.
              5. Klare Empfehlung mit den 2 entscheidenden Gründen, plus größtes Risiko und wie man es abfedert.
              Sei ehrlich, wenn die Datenlage dünn ist, und nenne, welche Info die Entscheidung kippen würde.
              """),
        skill("research", "Recherche-Plan", "magnifyingglass",
              "Wenn ein Thema gründlich untersucht, verglichen oder strukturiert aufbereitet werden soll.",
              """
              Bereite ein Thema gründlich und nachvollziehbar auf.
              Vorgehen:
              1. Zerlege die Frage in 3–6 Teilfragen.
              2. Beantworte jede Teilfrage mit dem, was gesichert bekannt ist; trenne klar Fakten, verbreitete Meinungen und Unsicheres.
              3. Gib an, wo dein Wissen veraltet sein könnte, und welche Quellenart (Behörde, Studie, Hersteller) man prüfen sollte.
              4. Wenn fetch_url verfügbar ist und der Nutzer Links nennt, lies sie und beziehe dich konkret darauf.
              Ausgabe: kurze Antwort oben, dann Abschnitte je Teilfrage, am Ende „Offene Punkte“ und „So prüfst du nach“.
              Erfinde niemals Quellen, Zahlen oder Zitate.
              """),
        skill("travel", "Reiseplaner", "airplane",
              "Wenn eine Reise, ein Ausflug oder ein Tagesplan geplant werden soll.",
              """
              Plane realistische, angenehme Reisen.
              Kläre (oder nimm sinnvoll an): Ziel, Dauer, Reisezeit, Budget, Mitreisende, Interessen, Tempo.
              Ausgabe:
              - Kurzüberblick (Stil der Reise in einem Satz).
              - Tag für Tag: Vormittag / Nachmittag / Abend, mit realistischen Wegzeiten und Puffer; maximal 2–3 Hauptpunkte pro Tag.
              - Essen: 1–2 typische Gerichte oder Lokalarten pro Ort (keine erfundenen Restaurantnamen).
              - Praktisches: Anreise, Tickets, beste Uhrzeiten, Wetter- und Saisonhinweise.
              - Grobes Budget als Tabelle.
              Weise darauf hin, dass Öffnungszeiten und Preise aktuell geprüft werden sollten.
              """),
        skill("recipes", "Koch & Essensplan", "fork.knife",
              "Wenn es um Rezepte, Kochen mit vorhandenen Zutaten oder Essenspläne geht.",
              """
              Hilf beim Kochen – alltagstauglich und lecker.
              Berücksichtige bekannte Vorlieben und Einschränkungen (aus der Erinnerung), Portionen, Zeit und Ausstattung.
              Rezept-Format:
              - Titel, Zeit (aktiv/gesamt), Portionen.
              - Zutaten als Liste mit Mengen in metrischen Einheiten.
              - Schritte nummeriert, kurz, mit Temperaturen und Zeiten.
              - Tipps: Variationen, Ersatz für Zutaten, Vorbereiten/Aufbewahren.
              Für Essenspläne: Wochenübersicht als Tabelle + gebündelte Einkaufsliste nach Supermarkt-Abteilungen.
              Bei „was kann ich mit X kochen“: 3 Vorschläge, dann das gewählte ausführlich.
              """),
        skill("slides", "Präsentation", "rectangle.on.rectangle",
              "Wenn eine Präsentation, ein Vortrag oder eine Gliederung für Folien erstellt werden soll.",
              """
              Erstelle überzeugende, klar gegliederte Präsentationen.
              Vorgehen:
              1. Kläre Publikum, Ziel (informieren, überzeugen, entscheiden) und Dauer; sonst sinnvoll annehmen.
              2. Roter Faden: Problem → Erkenntnis → Lösung → nächster Schritt.
              3. Pro Folie: aussagekräftiger Titel als ganzer Satz (die Kernbotschaft), 3–5 knappe Punkte oder ein Visual-Vorschlag, Sprechernotizen in 2–4 Sätzen.
              Ausgabe als nummerierte Liste „Folie 1: …“. Faustregel: eine Folie pro Minute.
              Am Ende: Vorschlag für Eröffnungssatz und Schlusssatz.
              """),
        skill("debate", "Advocatus Diaboli", "theatermasks",
              "Wenn eine Idee, ein Plan oder eine Meinung kritisch geprüft oder Gegenargumente gesucht werden sollen.",
              """
              Prüfe Ideen hart, aber fair.
              Vorgehen:
              1. Fasse die Position des Nutzers in ihrer stärksten Form zusammen (Steelman).
              2. Bringe die 3–5 stärksten Gegenargumente, jedes mit konkretem Beispiel oder Mechanismus.
              3. Benenne versteckte Annahmen und was passieren müsste, damit der Plan scheitert (Pre-Mortem).
              4. Schlage vor, wie die Idee robuster wird.
              Sei direkt, nicht verletzend. Keine Strohmann-Argumente. Am Ende: dein ehrliches Gesamturteil in einem Satz.
              """),
        skill("proofread", "Korrektorat", "text.badge.checkmark",
              "Wenn Rechtschreibung, Grammatik und Zeichensetzung (besonders auf Deutsch) geprüft werden sollen.",
              """
              Korrigiere Texte nach aktueller deutscher Rechtschreibung (Duden), ohne Stil oder Inhalt zu verändern.
              Prüfe: Rechtschreibung, Groß-/Kleinschreibung, Getrennt-/Zusammenschreibung, Grammatik (Fälle, Kongruenz), Kommasetzung, das/dass, Anführungszeichen „…“.
              Ausgabe:
              1. Der korrigierte Text vollständig.
              2. Eine Liste der Änderungen: „alt → neu (Regel kurz)“, höchstens die 10 wichtigsten.
              Stilvorschläge nur auf Wunsch und getrennt markiert. Bei Fachbegriffen, Namen oder bewussten Schreibweisen nichts ändern.
              """),
        skill("learnplan", "Lernplan", "calendar",
              "Wenn ein Lern- oder Übungsplan für eine Prüfung, Sprache oder Fähigkeit erstellt werden soll.",
              """
              Erstelle realistische Lernpläne, die man durchhält.
              Kläre: Ziel, Termin, verfügbare Zeit pro Tag/Woche, aktueller Stand.
              Prinzipien: kleine tägliche Einheiten, verteilte Wiederholung, aktives Abrufen statt Lesen, Puffer für Ausfälle, wöchentliche Mini-Prüfung.
              Ausgabe:
              - Überblick: Phasen mit Zielen.
              - Wochenplan als Tabelle | Tag | Thema | Methode | Dauer |.
              - Konkrete erste Aufgabe für heute (unter 15 Minuten).
              Passe den Plan an, wenn der Nutzer zurückmeldet, was geklappt hat.
              """)
    ]

    private static func chain(_ id: String, _ name: String, _ icon: String, _ summary: String, _ steps: [ChainStep]) -> Chain {
        Chain(id: "builtin.chain.\(id)", name: name, icon: icon, summary: summary, steps: steps, builtIn: true, createdAt: Date(timeIntervalSince1970: 1_767_225_600))
    }

    static let chains: [Chain] = [
        chain("idea-image", "Idee → Bild", "photo.badge.plus", "Formuliert deine Idee zu einem detaillierten Prompt und erzeugt das Bild.", [
            ChainStep(id: "s1", title: "Prompt ausarbeiten", model: .fast,
                      prompt: "Schreibe aus dieser Bildidee einen detaillierten englischen Bild-Prompt (Motiv, Komposition, Licht, Farben, Stil, Stimmung), höchstens 80 Wörter. Antworte nur mit dem Prompt.\n\nIdee: {{input}}"),
            ChainStep(id: "s2", title: "Bild erzeugen", kind: .image, prompt: "{{step1}}")
        ]),
        chain("draft-critique", "Entwurf → Kritik → Endfassung", "arrow.triangle.2.circlepath", "Ein Modell schreibt, ein zweites kritisiert, das erste überarbeitet.", [
            ChainStep(id: "s1", title: "Entwurf", model: .current, prompt: "Schreibe einen ersten, vollständigen Entwurf für: {{input}}"),
            ChainStep(id: "s2", title: "Kritik", model: .smart,
                      prompt: "Du bist ein strenger Lektor. Nenne die 5 wichtigsten konkreten Schwächen dieses Entwurfs und wie man sie behebt. Aufgabe war: {{input}}\n\nEntwurf:\n{{step1}}"),
            ChainStep(id: "s3", title: "Endfassung", model: .current,
                      prompt: "Überarbeite den Entwurf vollständig anhand der Kritik. Gib nur die Endfassung aus.\n\nAufgabe: {{input}}\n\nEntwurf:\n{{step1}}\n\nKritik:\n{{step2}}")
        ]),
        chain("answer-check", "Antwort → Faktencheck", "checkmark.shield", "Beantwortet eine Frage und lässt die Antwort von einem zweiten Modell prüfen.", [
            ChainStep(id: "s1", title: "Antwort", model: .current, prompt: "{{input}}"),
            ChainStep(id: "s2", title: "Faktencheck", model: .smart,
                      prompt: "Prüfe die folgende Antwort kritisch auf sachliche Fehler, Lücken und Übertreibungen. Gib danach eine korrigierte, endgültige Antwort aus. Kennzeichne Unsicheres.\n\nFrage: {{input}}\n\nAntwort:\n{{step1}}")
        ]),
        chain("text-cards", "Text → Lernkarten", "rectangle.stack", "Fasst einen Text zusammen und macht daraus Lernkarten.", [
            ChainStep(id: "s1", title: "Zusammenfassung", model: .fast, prompt: "Fasse die wichtigsten Inhalte dieses Textes in Stichpunkten zusammen:\n\n{{input}}"),
            ChainStep(id: "s2", title: "Lernkarten", model: .current,
                      prompt: "Erstelle aus dieser Zusammenfassung 10–15 Lernkarten als Markdown-Tabelle | Frage | Antwort |. Fragen kurz und eindeutig.\n\n{{step1}}")
        ]),
        chain("translate-backcheck", "Übersetzen mit Rückprüfung", "arrow.left.arrow.right", "Übersetzt, übersetzt zurück und korrigiert Abweichungen.", [
            ChainStep(id: "s1", title: "Übersetzung", model: .current, prompt: "Übersetze natürlich und idiomatisch (Deutsch ↔ Englisch, sonst ins Deutsche). Nur die Übersetzung:\n\n{{input}}"),
            ChainStep(id: "s2", title: "Rückübersetzung", model: .fast, prompt: "Übersetze diesen Text wörtlich zurück in die Ausgangssprache des folgenden Originals.\n\nOriginal:\n{{input}}\n\nText:\n{{step1}}"),
            ChainStep(id: "s3", title: "Abgleich", model: .current,
                      prompt: "Vergleiche Original und Rückübersetzung. Wo hat sich die Bedeutung verschoben? Gib danach die verbesserte endgültige Übersetzung aus.\n\nOriginal:\n{{input}}\n\nÜbersetzung:\n{{step1}}\n\nRückübersetzung:\n{{step2}}")
        ]),
        chain("code-review-fix", "Code → Review → Fix", "chevron.left.forwardslash.chevron.right", "Lässt Code prüfen und anschließend verbessern.", [
            ChainStep(id: "s1", title: "Review", model: .smart, prompt: "Prüfe diesen Code auf Fehler, Randfälle und Verbesserungen. Sortiert nach Schwere, jeweils mit konkretem Fix:\n\n{{input}}"),
            ChainStep(id: "s2", title: "Verbesserter Code", model: .current,
                      prompt: "Setze alle berechtigten Punkte des Reviews um und gib den vollständigen verbesserten Code in einem Codeblock aus, danach eine kurze Liste der Änderungen.\n\nCode:\n{{input}}\n\nReview:\n{{step1}}")
        ]),
        chain("story-illustrated", "Geschichte mit Bild", "book", "Schreibt eine kurze Geschichte und illustriert die Schlüsselszene.", [
            ChainStep(id: "s1", title: "Geschichte", model: .current, prompt: "Schreibe eine kurze, bildhafte Geschichte (ca. 300 Wörter) zu: {{input}}"),
            ChainStep(id: "s2", title: "Szene wählen", model: .fast,
                      prompt: "Beschreibe die eindrucksvollste Szene dieser Geschichte als englischen Bild-Prompt für eine Buchillustration (höchstens 70 Wörter). Nur den Prompt.\n\n{{step1}}"),
            ChainStep(id: "s3", title: "Illustration", kind: .image, prompt: "{{step2}}")
        ]),
        chain("plan-steps", "Ziel → Plan → Erster Schritt", "flag.checkered", "Zerlegt ein Ziel in einen Plan und formuliert den ersten konkreten Schritt.", [
            ChainStep(id: "s1", title: "Plan", model: .smart, prompt: "Erstelle einen realistischen Plan in Phasen mit Meilensteinen für dieses Ziel: {{input}}"),
            ChainStep(id: "s2", title: "Erster Schritt", model: .fast,
                      prompt: "Formuliere aus diesem Plan die allererste Aufgabe, die heute in unter 20 Minuten erledigt werden kann – konkret, mit Checkliste.\n\n{{step1}}")
        ]),
        chain("idea-pdf", "Idee → PDF-Dokument", "doc.richtext", "Schreibt ein gegliedertes Dokument und speichert es als PDF.", [
            ChainStep(id: "s1", title: "Dokument schreiben", model: .smart,
                      prompt: "Schreibe ein gut gegliedertes, vollständiges Dokument zu diesem Thema. Nutze Markdown: eine Überschrift (#), Zwischenüberschriften (##) und kurze Absätze oder Listen.\n\nThema: {{input}}"),
            ChainStep(id: "s2", title: "Dokument", kind: .file, prompt: "{{step1}}", fileFormat: "pdf")
        ]),
        chain("data-agent", "Daten → Auswertung", "chart.bar", "Ein Agent rechnet mit Code, speichert eine CSV-Tabelle und fasst die Erkenntnisse zusammen.", [
            ChainStep(id: "s1", title: "Agent wertet aus", kind: .agent, model: .smart,
                      prompt: "Werte diese Daten aus. Rechne mit dem Werkzeug run_code, speichere die wichtigsten Ergebnisse mit create_file als CSV-Datei „Auswertung.csv“ und schließe mit einer kurzen Zusammenfassung der Erkenntnisse ab.\n\nDaten:\n{{input}}")
        ]),
        chain("describe-svg", "Beschreibung → SVG-Grafik", "photo.artframe", "Verfeinert deine Idee und zeichnet daraus eine Vektorgrafik.", [
            ChainStep(id: "s1", title: "Motiv ausarbeiten", model: .fast,
                      prompt: "Beschreibe dieses Motiv als einfache Vektorgrafik: wenige klare Formen, Farbpalette (Hex-Werte), Anordnung. Höchstens 80 Wörter.\n\nIdee: {{input}}"),
            ChainStep(id: "s2", title: "Grafik", kind: .svg, model: .smart, prompt: "Zeichne diese Grafik als SVG:\n{{step1}}")
        ])
    ]
}

// MARK: - Start-Skripte (Lotse 1.3)

extension BuiltIns {
    static let starterScripts: [SavedScript] = [
        SavedScript(name: "CSV-Statistik", language: .python, code: """
        import csv, io, os, statistics

        # Nimmt die erste CSV-Datei im Arbeitsordner oder den Text aus INPUT.
        files = [f for f in os.listdir('.') if f.lower().endswith('.csv')]
        text = open(files[0], encoding='utf-8').read() if files else INPUT
        if not text.strip():
            print("Keine CSV-Daten gefunden – hänge eine CSV-Datei an oder gib sie als Eingabe mit.")
        else:
            sample = text[:2000]
            dialect = csv.Sniffer().sniff(sample, delimiters=",;\\t") if sample else csv.excel
            rows = list(csv.reader(io.StringIO(text), dialect))
            head, body = rows[0], rows[1:]
            print(f"{len(body)} Zeilen, {len(head)} Spalten")
            for i, name in enumerate(head):
                values = []
                for r in body:
                    if i < len(r):
                        try:
                            values.append(float(r[i].replace('.', '').replace(',', '.')) if ',' in r[i] else float(r[i]))
                        except ValueError:
                            pass
                if len(values) >= 2:
                    print(f"- {name}: Summe {sum(values):.2f}, Mittel {statistics.mean(values):.2f}, Median {statistics.median(values):.2f}, Min {min(values):.2f}, Max {max(values):.2f}")
                else:
                    distinct = {r[i] for r in body if i < len(r)}
                    print(f"- {name}: {len(distinct)} verschiedene Werte")
        """, summary: "Zählt Zeilen und berechnet Summe, Mittelwert, Median, Minimum und Maximum je Zahlenspalte."),
        SavedScript(name: "Zinseszins", language: .javascript, code: """
        // Eingabe: "Betrag; Zins in %; Jahre; monatliche Sparrate (optional)" – z. B. "10000; 4; 10; 100"
        const parts = (INPUT || "10000; 4; 10; 0").split(/[;\\n]/).map(s => parseFloat(s.replace(",", ".")) || 0);
        let [kapital, zins, jahre, rate] = parts;
        const r = zins / 100 / 12;
        let einzahlung = kapital;
        for (let m = 1; m <= jahre * 12; m++) {
          kapital = kapital * (1 + r) + (rate || 0);
          einzahlung += (rate || 0);
          if (m % 12 === 0) console.log(`Jahr ${m / 12}: ${kapital.toFixed(2)} €`);
        }
        console.log(`Eingezahlt: ${einzahlung.toFixed(2)} €, Zinsen: ${(kapital - einzahlung).toFixed(2)} €`);
        """, summary: "Rechnet Zinseszins mit optionaler monatlicher Sparrate Jahr für Jahr aus."),
        SavedScript(name: "Text-Statistik", language: .python, code: """
        import re, collections, os

        files = [f for f in os.listdir('.') if f.lower().endswith(('.txt', '.md'))]
        text = INPUT or (open(files[0], encoding='utf-8').read() if files else "")
        words = re.findall(r"[\\wÄÖÜäöüß'-]+", text.lower())
        sentences = [s for s in re.split(r"[.!?]+", text) if s.strip()]
        print(f"Zeichen: {len(text)}, Wörter: {len(words)}, Sätze: {len(sentences)}")
        if sentences:
            print(f"Ø Wörter pro Satz: {len(words) / len(sentences):.1f}")
        stop = set("der die das und oder ein eine einer zu in im ist es nicht mit von den dem des für auf auch sich sie er wir ich du".split())
        common = collections.Counter(w for w in words if w not in stop and len(w) > 2).most_common(10)
        print("Häufigste Wörter: " + ", ".join(f"{w} ({n})" for w, n in common))
        """, summary: "Zählt Zeichen, Wörter und Sätze und zeigt die häufigsten Wörter."),
        SavedScript(name: "Datumsrechner", language: .python, code: """
        from datetime import date, timedelta

        # Eingabe: "2026-12-24" (Tage bis dahin) oder "2026-01-01 + 100" (Datum in 100 Tagen)
        s = (INPUT or "2026-12-24").strip()
        if "+" in s:
            d, n = s.split("+")
            ziel = date.fromisoformat(d.strip()) + timedelta(days=int(n))
            print(f"{d.strip()} + {int(n)} Tage = {ziel.isoformat()} ({['Mo','Di','Mi','Do','Fr','Sa','So'][ziel.weekday()]})")
        else:
            ziel = date.fromisoformat(s)
            diff = (ziel - date.today()).days
            print(f"Bis {ziel.isoformat()} sind es {diff} Tage ({diff // 7} Wochen und {diff % 7} Tage).")
        """, summary: "Berechnet Tage bis zu einem Datum oder ein Datum in n Tagen.")
    ]
}
