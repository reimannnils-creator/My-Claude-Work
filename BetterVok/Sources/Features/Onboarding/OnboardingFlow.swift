import SwiftUI

// ============================================================================
// Einrichtung (onboarding.js): Willkommen · Name, Nachname, Alter · „Besseres Gedächtnis importieren?“ · Stufe · Fächer · Ziel · Ton · Start.
// Antworten gehen sofort ins Profil. Danach geht es DIREKT zum Hochladen (Upload-first).
// ============================================================================

@MainActor struct OnboardingFlow: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter
    @EnvironmentObject private var services: AppServices

    @State private var step = 0
    @State private var ageText = ""
    private let last = 7

    var body: some View {
        VStack(spacing: 0) {
            topBar
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    content
                }
                .padding(.horizontal, 20)
                .padding(.top, 8)
                .padding(.bottom, 24)
                .frame(maxWidth: 560)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)
            footer
        }
        .bvScreen()
        .onAppear { ageText = store.profile.age > 0 ? String(store.profile.age) : "" }
    }

    // MARK: Gerüst

    private var topBar: some View {
        HStack(spacing: 10) {
            if step > 0 {
                Button { withAnimation(.easeOut(duration: 0.2)) { step -= 1 } } label: {
                    ArtIcon.ic("back", 24, tint: Theme.wolf).frame(width: 44, height: 44).contentShape(Rectangle())
                }
                .buttonStyle(PressableStyle(scale: 0.9))
                .accessibilityLabel("Zurück")
                BVProgressBar(value: Double(step) / Double(last + 1), tint: Theme.greenB, height: 14)
                    .accessibilityLabel("Einrichtung, Schritt \(step) von \(last)")
            } else {
                Spacer().frame(height: 44)
            }
        }
        .padding(.horizontal, 14)
        .frame(maxWidth: 560)
        .frame(maxWidth: .infinity)
    }

    @ViewBuilder private var content: some View {
        switch step {
        case 0: welcome
        case 1: nameStep
        case 2: MemoryImportStep()
        case 3: levelStep
        case 4: subjectsStep
        case 5: goalStep
        case 6: toneStep
        default: startStep
        }
    }

    @ViewBuilder private var footer: some View {
        if step == 0 {
            VStack(spacing: 6) {
                ChunkyButton(wide: true, action: { advance() }, label: { Text("Piks einrichten") })
                Button("Später einrichten") { finish(openUpload: false, sample: false) }
                    .bvFont(16, .heavy).foregroundStyle(Theme.blueInk).frame(minHeight: 44)
            }
            .padding(.horizontal, 20).padding(.bottom, 10)
            .frame(maxWidth: 560).frame(maxWidth: .infinity)
        } else if step < last {
            ChunkyButton(wide: true, action: { advance() }, label: { Text("Weiter") })
                .padding(.horizontal, 20).padding(.bottom, 10)
                .frame(maxWidth: 560).frame(maxWidth: .infinity)
        }
    }

    private func advance() {
        if step == 1 { commitAge() }
        withAnimation(.easeOut(duration: 0.2)) { if step < last { step += 1 } }
    }

    private func commitAge() {
        let digits = ageText.filter { $0.isNumber }
        if let a = Int(digits), a >= 5, a <= 99 { store.profile.age = a } else if digits.isEmpty { store.profile.age = 0 }
    }

    private func ask(_ mood: MascotMood, _ q: String) -> some View {
        HStack(alignment: .center, spacing: 10) {
            MascotView(kind: .piks, mood: mood, width: 110)
            SpeechBubble(tail: .left) {
                Text(q).bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.ink)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Piks fragt: \(q)")
    }

    // MARK: Schritte

    private var welcome: some View {
        VStack(spacing: 14) {
            MascotView(kind: .piks, mood: .happy, width: 250)
                .padding(.top, 8)
            CastLineup(kinds: [.fuchs, .otti, .nuss, .bruno, .hoppel], size: 66)
                .padding(.top, -6)
            (Text("Lerne ") + Text("deinen").foregroundColor(Theme.greenInk) + Text(" Schulstoff."))
                .bvDisplay(34, relativeTo: .largeTitle)
                .foregroundStyle(Theme.ink)
                .multilineTextAlignment(.center)
            Text("Fotografiere deine Vokabellisten und Merkzettel. Piks und seine Freunde aus dem Wald machen daraus einen Kurs mit Lektionen, Spielen, Rollenspielen, Serie und Rangliste.")
                .bvFont(17, .bold).foregroundStyle(Theme.wolf).multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
    }

    private var nameStep: some View {
        VStack(alignment: .leading, spacing: 14) {
            ask(.idle, "Wie heißt du?")
            labeled("Vorname (darf leer bleiben)") {
                BVField(placeholder: "Vorname", text: $store.profile.firstName, capitalization: .words)
                    .textContentType(.givenName)
            }
            labeled("Nachname (darf leer bleiben)") {
                BVField(placeholder: "Nachname", text: $store.profile.lastName, capitalization: .words)
                    .textContentType(.familyName)
            }
            labeled("Alter (hilft Piks, den richtigen Ton zu treffen)") {
                BVField(placeholder: "z. B. 14", text: $ageText, keyboard: .numberPad, capitalization: .never)
                    .onChange(of: ageText) { _, new in
                        let d = String(new.filter { $0.isNumber }.prefix(2))
                        if d != new { ageText = d }
                    }
            }
            Text("Name und Alter bleiben auf diesem Gerät.")
                .bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
        }
    }

    private var levelStep: some View {
        VStack(alignment: .leading, spacing: 14) {
            ask(.idle, "In welcher Stufe bist du?")
            FlowLayout {
                ForEach(Options.levels, id: \.self) { l in
                    BVChip(title: l, selected: store.profile.level == l) {
                        store.profile.level = store.profile.level == l ? "" : l
                    }
                }
            }
        }
    }

    private var subjectsStep: some View {
        VStack(alignment: .leading, spacing: 14) {
            ask(.idle, "Was lernst du gerade?")
            Text("Wähle alles, was passt. Für jedes Fach kannst du später einen Kurs aus Fotos anlegen.")
                .bvFont(16, .bold).foregroundStyle(Theme.wolf)
            FlowLayout {
                ForEach(store.allSubjects) { s in
                    let on = store.profile.subjects.contains(s.id)
                    BVChip(title: s.name, selected: on) {
                        if on { store.profile.subjects.removeAll { $0 == s.id } } else { store.profile.subjects.append(s.id) }
                    }
                }
            }
        }
    }

    private var goalStep: some View {
        VStack(alignment: .leading, spacing: 12) {
            ask(.idle, "Wie viel pro Tag?")
            Text("Eine Lektion bringt etwa 10 XP. Das Ziel kannst du jederzeit ändern.")
                .bvFont(16, .bold).foregroundStyle(Theme.wolf)
            ForEach(Options.goals.indices, id: \.self) { i in
                let g = Options.goals[i]
                choiceRow(title: "\(g.name) · \(g.xp) XP", detail: g.desc, selected: store.profile.goal == g.xp) { store.profile.goal = g.xp }
            }
        }
    }

    private var toneStep: some View {
        let ex = Options.tones.first(where: { $0.id == store.profile.tone }) ?? Options.tones[0]
        return VStack(alignment: .leading, spacing: 12) {
            ask(.idle, "Wie soll ich mit dir reden?")
            ForEach(Options.tones.indices, id: \.self) { i in
                let t = Options.tones[i]
                choiceRow(title: t.name, detail: t.desc, selected: store.profile.tone == t.id) { store.profile.tone = t.id }
            }
            SpeechBubble(tail: .none, fill: Theme.honeyL) {
                Text(ex.example).bvFont(16, .bold).foregroundStyle(Theme.ink)
            }
            Text("Probe: So klingt Piks im Ton „\(ex.name)“.")
                .bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
        }
    }

    private var startStep: some View {
        VStack(alignment: .leading, spacing: 14) {
            ask(.happy, "Womit startest du?")
            bigOption(icon: "camera", title: "Eigenen Kurs erstellen", detail: "Aus Fotos deiner Hefte, einem Scan oder eingetipptem Text", tint: Theme.green, tintLight: Theme.greenL) {
                finish(openUpload: true, sample: false)
            }
            bigOption(icon: "cards", title: "Beispielkurs ansehen", detail: "Fertig gebaut, damit du den Ablauf siehst", tint: Theme.blue, tintLight: Theme.blueL) {
                finish(openUpload: false, sample: true)
            }
        }
    }

    // MARK: Bausteine

    private func labeled<C: View>(_ title: String, @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
            content()
        }
    }

    private func choiceRow(title: String, detail: String, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).bvFont(18, .heavy).foregroundStyle(Theme.ink)
                    Text(detail).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                }
                Spacer()
                if selected { ArtIcon.ic("check", 22, tint: Theme.green) }
            }
            .padding(.horizontal, 16)
            .frame(minHeight: 64)
            .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(selected ? Theme.goldL : Theme.snow))
            .overlay(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).strokeBorder(selected ? Theme.gold : Color.clear, lineWidth: 2.5))
            .liftSmall()
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle())
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    private func bigOption(icon: String, title: String, detail: String, tint: Color, tintLight: Color, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 14) {
                ArtIcon.ic(icon, 28, tint: tint)
                    .frame(width: 52, height: 52)
                    .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(tintLight))
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).bvFont(18, .heavy).foregroundStyle(Theme.ink)
                    Text(detail).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                }
                Spacer(minLength: 0)
            }
            .padding(14)
            .frame(minHeight: 84)
            .bvTile(radius: Theme.rM)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle())
    }

    // MARK: Abschluss

    private func finish(openUpload: Bool, sample: Bool) {
        commitAge()
        if sample {
            let wanted = store.profile.subjects.first(where: { ["en", "la", "bio", "ma", "ge"].contains($0) }) ?? "en"
            if let c = store.addSampleCourse(subject: wanted) { store.currentCourseID = c.id }
        }
        services.feedback.play(.win)
        store.onboarded = true
        if openUpload {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) { router.present(.upload(firstCourse: true)) }
        }
    }
}
