import SwiftUI

/// Startbildschirm (Anmeldung): oben der Schriftzug „StrawMind“ und das E-Mail-Feld,
/// unten „Ich habe schon ein Konto“, ganz unten das große Logo, links und rechts angeschnitten.
/// Neues Konto ist der Standard; Apple und Google als kleine runde Knöpfe.
struct LoginView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit

    enum Mode { case register, login, verify, forgot }
    @State private var mode: Mode = .register
    @State private var email = ""
    @State private var password = ""
    @State private var password2 = ""
    @State private var code = ""
    @State private var busy = false
    @State private var error: String?
    @State private var info: String?
    @FocusState private var focus: Field?

    enum Field { case email, password, password2, code }

    var body: some View {
        GeometryReader { geo in
            ZStack {
                StyleBackground(glow: true)
                BleedLogo()
                    .ignoresSafeArea(.keyboard)
                VStack(spacing: 0) {
                    ScrollView {
                        VStack(spacing: Space.l) {
                            VStack(spacing: 4) {
                                Wordmark()
                                Text(subtitle)
                                    .font(.subheadline)
                                    .foregroundStyle(kit.secondaryText)
                                    .multilineTextAlignment(.center)
                            }
                            .padding(.top, 40)
                            .padding(.bottom, Space.s)

                            if let error { Banner(kind: .error, text: error) }
                            if let info { Banner(kind: .success, text: info) }

                            Group {
                                switch mode {
                                case .register: registerForm
                                case .login: loginForm
                                case .verify: verifyForm
                                case .forgot: forgotForm
                                }
                            }
                            .transition(.blurReplace)

                            if mode == .register || mode == .login { socialRow }
                        }
                        .padding(.horizontal, Space.xl)
                        .readableWidth(440)
                    }
                    .scrollDismissesKeyboard(.interactively)
                    .scrollBounceBehavior(.basedOnSize)

                    bottomLinks
                        .padding(.bottom, BleedLogo.height(for: geo.size.width) - geo.safeAreaInsets.bottom + Space.m)
                }
            }
        }
        .animation(.smooth, value: mode)
        .animation(.smooth, value: showPasswords)
        .disabled(busy)
    }

    private var subtitle: String {
        switch mode {
        case .register: return "Erstelle dein Konto"
        case .login: return "Willkommen zurück"
        case .verify: return "Wir haben dir einen 6-stelligen Code an \(email) geschickt."
        case .forgot: return "Wir schicken dir einen Link zum Zurücksetzen."
        }
    }

    /// Passwortfelder erscheinen erst, wenn eine E-Mail-Adresse eingetippt ist.
    private var showPasswords: Bool { email.contains("@") }

    // MARK: Unten

    private var bottomLinks: some View {
        VStack(spacing: Space.s) {
            switch mode {
            case .register:
                Button("Ich habe schon ein Konto") { switchMode(.login) }
                    .font(.subheadline.weight(.light))
                    .foregroundStyle(Brand.ink)
            case .login:
                Button("Neues Konto erstellen") { switchMode(.register) }
                    .font(.subheadline.weight(.light))
                    .foregroundStyle(Brand.ink)
            case .verify, .forgot:
                Button("Zurück") { switchMode(.login) }
                    .font(.subheadline.weight(.light))
                    .foregroundStyle(Brand.ink)
            }
            HStack(spacing: Space.l) {
                Link("Datenschutz", destination: API.baseURL.appendingPathComponent("datenschutz"))
                Link("Impressum", destination: API.baseURL.appendingPathComponent("impressum"))
                Link("Hilfe", destination: API.baseURL.appendingPathComponent("support"))
            }
            .font(.caption2)
            .foregroundStyle(kit.secondaryText)
        }
    }

    private func switchMode(_ m: Mode) {
        error = nil
        info = nil
        mode = m
    }

    /// Apple und Google als kleine runde Glas-Knöpfe.
    private var socialRow: some View {
        VStack(spacing: Space.s) {
            HStack(spacing: Space.s) {
                Rectangle().fill(Brand.line).frame(height: 1)
                Text("oder weiter mit").font(.caption2).foregroundStyle(Brand.ink3).fixedSize()
                Rectangle().fill(Brand.line).frame(height: 1)
            }
            GlassEffectContainer(spacing: 12) {
                HStack(spacing: 12) {
                    Button { web(provider: "apple") } label: {
                        Image(systemName: "apple.logo").font(.system(size: 18, weight: .regular)).foregroundStyle(Brand.ink)
                            .frame(width: 46, height: 46)
                            .strawGlass(in: Circle(), interactive: true)
                    }
                    .accessibilityLabel("Mit Apple anmelden")
                    Button { web(provider: "google") } label: {
                        Text("G").font(.system(size: 19, weight: .regular, design: .rounded)).foregroundStyle(Brand.ink)
                            .frame(width: 46, height: 46)
                            .strawGlass(in: Circle(), interactive: true)
                    }
                    .accessibilityLabel("Mit Google anmelden")
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.top, Space.s)
    }

    // MARK: Formulare

    private var loginForm: some View {
        VStack(spacing: Space.s) {
            field("E-Mail-Adresse", text: $email, symbol: "envelope", content: .emailAddress)
                .focused($focus, equals: .email)
            secure("Passwort", text: $password)
                .focused($focus, equals: .password)
            primary("Anmelden") {
                try await finish(await AuthService.shared.login(email: email.trimmed, password: password))
            }
            .disabled(email.trimmed.isEmpty || password.isEmpty)
            Button("Passwort vergessen?") { switchMode(.forgot) }
                .font(.caption)
                .foregroundStyle(kit.secondaryText)
                .padding(.top, 2)
        }
    }

    private var registerForm: some View {
        VStack(spacing: Space.s) {
            field("E-Mail-Adresse", text: $email, symbol: "envelope", content: .emailAddress)
                .focused($focus, equals: .email)
            if showPasswords {
                secure("Passwort (mindestens 8 Zeichen)", text: $password, new: true)
                    .focused($focus, equals: .password)
                    .transition(.opacity.combined(with: .move(edge: .top)))
                secure("Passwort wiederholen", text: $password2, new: true)
                    .focused($focus, equals: .password2)
                    .transition(.opacity.combined(with: .move(edge: .top)))
            }
            primary("Konto erstellen") {
                guard showPasswords else { focus = .email; throw APIError(status: 0, message: "Bitte gib deine E-Mail-Adresse ein.", code: "email") }
                guard password.count >= 8 else { throw APIError(status: 0, message: "Das Passwort braucht mindestens 8 Zeichen.", code: "pw") }
                guard password == password2 else { throw APIError(status: 0, message: "Die Passwörter stimmen nicht überein.", code: "pw") }
                try await AuthService.shared.register(email: email.trimmed, password: password)
                mode = .verify
            }
        }
    }

    private var verifyForm: some View {
        VStack(spacing: Space.m) {
            TextField("123456", text: $code)
                .keyboardType(.numberPad)
                .textContentType(.oneTimeCode)
                .font(.system(size: 28, weight: .ultraLight, design: .monospaced))
                .multilineTextAlignment(.center)
                .padding(.vertical, Space.m)
                .strawGlass(in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                .onChange(of: code) { _, v in code = String(v.filter(\.isNumber).prefix(6)) }
            primary("Bestätigen") {
                try await finish(await AuthService.shared.verify(email: email.trimmed, code: code))
            }
            .disabled(code.count < 6)
            Button("Code erneut senden") {
                Task {
                    try? await AuthService.shared.resendCode(email: email.trimmed)
                    info = "Neuer Code ist unterwegs."
                }
            }
            .font(.subheadline)
        }
    }

    private var forgotForm: some View {
        VStack(spacing: Space.m) {
            field("E-Mail", text: $email, symbol: "envelope", content: .emailAddress)
            primary("Link senden") {
                try await AuthService.shared.requestPasswordReset(email: email.trimmed)
                info = "Falls es ein Konto mit dieser E-Mail gibt, kommt gleich ein Link. Danach meldest du dich hier wieder an."
                mode = .login
            }
        }
    }

    // MARK: Bausteine

    private func field(_ title: String, text: Binding<String>, symbol: String, content: UITextContentType) -> some View {
        HStack(spacing: Space.m) {
            Image(systemName: symbol).font(.footnote).foregroundStyle(Brand.ink3)
            TextField(title, text: text)
                .textContentType(content)
                .keyboardType(.emailAddress)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .submitLabel(.next)
        }
        .padding(.horizontal, Space.l)
        .frame(height: 46)
        .strawGlass(in: Capsule())
    }

    private func secure(_ title: String, text: Binding<String>, new: Bool = false) -> some View {
        HStack(spacing: Space.m) {
            Image(systemName: "lock").font(.footnote).foregroundStyle(Brand.ink3)
            SecureField(title, text: text).textContentType(new ? .newPassword : .password)
        }
        .padding(.horizontal, Space.l)
        .frame(height: 46)
        .strawGlass(in: Capsule())
    }

    /// Hauptknopf: schwarz mit weißer Schrift (weniger Pink).
    private func primary(_ title: String, action: @escaping () async throws -> Void) -> some View {
        Button {
            Task {
                busy = true; error = nil
                do { try await action() } catch { self.error = error.localizedDescription }
                busy = false
            }
        } label: {
            HStack(spacing: 8) {
                if busy { ProgressView().tint(.white) }
                Text(title).font(.body.weight(.light))
            }
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity)
            .frame(height: 46)
            .background(kit.action, in: Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .padding(.top, 2)
    }

    private func web(provider: String) {
        Task {
            busy = true; error = nil
            do { try await finish(await AuthService.shared.webLogin(provider: provider)) }
            catch let e as APIError where e.code == "cancel" { }
            catch { self.error = error.localizedDescription }
            busy = false
        }
    }

    private func finish(_ token: String) async throws {
        await app.signIn(token: token)
    }
}

extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}
