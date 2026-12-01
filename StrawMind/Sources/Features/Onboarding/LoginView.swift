import SwiftUI

/// Anmeldung: Apple und Google über das sichere Browserfenster, dazu E-Mail mit Passwort und Bestätigungscode.
struct LoginView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit

    enum Mode { case start, login, register, verify, forgot }
    @State private var mode: Mode = .start
    @State private var email = ""
    @State private var password = ""
    @State private var password2 = ""
    @State private var code = ""
    @State private var busy = false
    @State private var error: String?
    @State private var info: String?
    @Namespace private var glassNS

    var body: some View {
        ZStack {
            StyleBackground()
            ScrollView {
                VStack(spacing: Space.xl) {
                    VStack(spacing: Space.m) {
                        StrawLogo(size: 84, animated: true)
                        Text("StrawMind").strawTitle(.largeTitle)
                        Text(subtitle).foregroundStyle(kit.secondaryText).multilineTextAlignment(.center)
                    }
                    .padding(.top, Space.xxl)

                    if let error { Banner(kind: .error, text: error) }
                    if let info { Banner(kind: .success, text: info) }

                    Group {
                        switch mode {
                        case .start: startButtons
                        case .login: loginForm
                        case .register: registerForm
                        case .verify: verifyForm
                        case .forgot: forgotForm
                        }
                    }
                    .transition(.blurReplace)

                    HStack(spacing: Space.l) {
                        Link("Datenschutz", destination: API.baseURL.appendingPathComponent("datenschutz"))
                        Link("Impressum", destination: API.baseURL.appendingPathComponent("impressum"))
                        Link("Hilfe", destination: API.baseURL.appendingPathComponent("support"))
                    }
                    .font(.footnote)
                    .foregroundStyle(kit.secondaryText)
                }
                .padding(Space.xl)
                .readableWidth(460)
            }
            .scrollDismissesKeyboard(.interactively)
        }
        .animation(.smooth, value: mode)
        .disabled(busy)
    }

    private var subtitle: String {
        switch mode {
        case .start: return "Melde dich an, um zu chatten, zu erstellen und Aufgaben abzugeben."
        case .login: return "Mit E-Mail und Passwort anmelden"
        case .register: return "Neues Konto erstellen"
        case .verify: return "Wir haben dir einen 6-stelligen Code an \(email) geschickt."
        case .forgot: return "Wir schicken dir einen Link zum Zurücksetzen."
        }
    }

    // MARK: Start

    private var startButtons: some View {
        GlassEffectContainer(spacing: Space.m) {
            VStack(spacing: Space.m) {
                Button { web(provider: "apple") } label: {
                    Label("Mit Apple anmelden", systemImage: "apple.logo").frame(maxWidth: .infinity)
                }
                .buttonStyle(.glassProminent)
                .tint(kit.scheme == .dark ? .white : .black)
                .foregroundStyle(kit.scheme == .dark ? .black : .white)
                .controlSize(.large)

                Button { web(provider: "google") } label: {
                    Label("Mit Google anmelden", systemImage: "g.circle.fill").frame(maxWidth: .infinity)
                }
                .buttonStyle(.glass)
                .controlSize(.large)

                Button { mode = .login } label: {
                    Label("Mit E-Mail anmelden", systemImage: "envelope.fill").frame(maxWidth: .infinity)
                }
                .buttonStyle(.glass)
                .controlSize(.large)

                Button("Neues Konto erstellen") { mode = .register }
                    .font(.subheadline.weight(.semibold))
                    .padding(.top, Space.s)
            }
        }
    }

    // MARK: Formulare

    private var loginForm: some View {
        VStack(spacing: Space.m) {
            field("E-Mail", text: $email, symbol: "envelope", content: .emailAddress)
            secure("Passwort", text: $password)
            primary("Anmelden") {
                try await finish(await AuthService.shared.login(email: email.trimmed, password: password))
            }
            .disabled(email.trimmed.isEmpty || password.isEmpty)
            HStack {
                Button("Passwort vergessen?") { mode = .forgot }
                Spacer()
                Button("Zurück") { mode = .start }
            }
            .font(.subheadline)
        }
    }

    private var registerForm: some View {
        VStack(spacing: Space.m) {
            field("E-Mail", text: $email, symbol: "envelope", content: .emailAddress)
            secure("Passwort (mindestens 8 Zeichen)", text: $password)
            secure("Passwort wiederholen", text: $password2)
            primary("Konto erstellen") {
                guard password.count >= 8 else { throw APIError(status: 0, message: "Das Passwort braucht mindestens 8 Zeichen.", code: "pw") }
                guard password == password2 else { throw APIError(status: 0, message: "Die Passwörter stimmen nicht überein.", code: "pw") }
                try await AuthService.shared.register(email: email.trimmed, password: password)
                mode = .verify
            }
            .disabled(email.trimmed.isEmpty || password.isEmpty)
            Button("Ich habe schon ein Konto") { mode = .login }.font(.subheadline)
        }
    }

    private var verifyForm: some View {
        VStack(spacing: Space.m) {
            TextField("123456", text: $code)
                .keyboardType(.numberPad)
                .textContentType(.oneTimeCode)
                .font(.system(size: 34, weight: .semibold, design: .monospaced))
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
            Button("Zurück") { mode = .login }.font(.subheadline)
        }
    }

    // MARK: Bausteine

    private func field(_ title: String, text: Binding<String>, symbol: String, content: UITextContentType) -> some View {
        HStack(spacing: Space.m) {
            Image(systemName: symbol).foregroundStyle(.secondary)
            TextField(title, text: text)
                .textContentType(content)
                .keyboardType(.emailAddress)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
        }
        .padding(.horizontal, Space.l)
        .frame(height: 52)
        .strawGlass(in: Capsule())
    }

    private func secure(_ title: String, text: Binding<String>) -> some View {
        HStack(spacing: Space.m) {
            Image(systemName: "lock").foregroundStyle(.secondary)
            SecureField(title, text: text).textContentType(.password)
        }
        .padding(.horizontal, Space.l)
        .frame(height: 52)
        .strawGlass(in: Capsule())
    }

    private func primary(_ title: String, action: @escaping () async throws -> Void) -> some View {
        Button {
            Task {
                busy = true; error = nil
                do { try await action() } catch { self.error = error.localizedDescription }
                busy = false
            }
        } label: {
            HStack(spacing: 8) {
                if busy { ProgressView().tint(kit.onAccent) }
                Text(title)
            }
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(.glassProminent)
        .tint(kit.accent)
        .controlSize(.large)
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
