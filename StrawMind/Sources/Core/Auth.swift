import Foundation
import Security
import AuthenticationServices
import UIKit

/// Speichert das Anmelde-Token sicher im Schlüsselbund.
enum Keychain {
    private static let service = "net.strawmind.app"

    static func set(_ value: String?, for key: String) {
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: key]
        SecItemDelete(query as CFDictionary)
        guard let value, let data = value.data(using: .utf8) else { return }
        var add = query
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        SecItemAdd(add as CFDictionary, nil)
    }

    static func get(_ key: String) -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: key,
            kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var out: AnyObject?
        guard SecItemCopyMatching(query as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }
}

/// Anmeldung: E-Mail/Passwort direkt, Apple und Google über die gesicherte Web-Anmeldung
/// (ASWebAuthenticationSession), die das Token über strawmind://auth zurückgibt.
@MainActor
final class AuthService: NSObject, ASWebAuthenticationPresentationContextProviding {
    static let shared = AuthService()
    private var webSession: ASWebAuthenticationSession?

    func login(email: String, password: String) async throws -> String {
        let r = try await API.shared.auth("login", ["email": email, "password": password])
        if r["mfa_required"].bool == true {
            throw APIError(status: 403, message: "Für dein Konto ist die Zwei-Faktor-Anmeldung aktiv. Bitte nutze „Im Browser anmelden“.", code: "mfa")
        }
        guard let token = r["access_token"].string else { throw APIError(status: 0, message: "Anmeldung fehlgeschlagen.", code: "auth") }
        return token
    }

    func register(email: String, password: String) async throws {
        _ = try await API.shared.auth("register", ["email": email, "password": password])
    }

    func verify(email: String, code: String) async throws -> String {
        let r = try await API.shared.auth("verify-otp", ["email": email, "otp_code": code])
        if r["mfa_required"].bool == true {
            throw APIError(status: 403, message: "Bitte schließe die Anmeldung im Browser ab (Zwei-Faktor).", code: "mfa")
        }
        guard let token = r["access_token"].string else { throw APIError(status: 0, message: "Bestätigung fehlgeschlagen.", code: "auth") }
        return token
    }

    func resendCode(email: String) async throws {
        _ = try await API.shared.auth("resend-otp", ["email": email])
    }

    func requestPasswordReset(email: String) async throws {
        _ = try? await API.shared.auth("reset-password-request", ["email": email])
    }

    /// Anmeldung im sicheren Browserfenster (Apple, Google, E-Mail mit 2FA).
    func webLogin(provider: String? = nil) async throws -> String {
        let state = UUID().uuidString.replacingOccurrences(of: "-", with: "") + UUID().uuidString.prefix(8)
        var comps = URLComponents(url: API.baseURL.appendingPathComponent("native-callback"), resolvingAgainstBaseURL: false)!
        comps.queryItems = [URLQueryItem(name: "state", value: String(state))]
        if let provider { comps.queryItems?.append(URLQueryItem(name: "provider", value: provider)) }
        let url = comps.url!
        return try await withCheckedThrowingContinuation { (cont: CheckedContinuation<String, Error>) in
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: "strawmind") { callback, error in
                if let error {
                    let cancelled = (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin
                    cont.resume(throwing: APIError(status: 0, message: cancelled ? "Anmeldung abgebrochen." : error.localizedDescription, code: cancelled ? "cancel" : "auth"))
                    return
                }
                guard let callback, let items = URLComponents(url: callback, resolvingAgainstBaseURL: false)?.queryItems,
                      let token = items.first(where: { $0.name == "token" })?.value,
                      items.first(where: { $0.name == "state" })?.value == String(state) else {
                    cont.resume(throwing: APIError(status: 0, message: "Die Anmeldung konnte nicht übernommen werden.", code: "auth"))
                    return
                }
                cont.resume(returning: token)
            }
            session.presentationContextProvider = self
            session.prefersEphemeralWebBrowserSession = true
            self.webSession = session
            session.start()
        }
    }

    nonisolated func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        MainActor.assumeIsolated {
            let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
            if let key = scenes.flatMap(\.windows).first(where: \.isKeyWindow) { return key }
            if let window = scenes.flatMap(\.windows).first { return window }
            // Ohne sichtbares Fenster gibt es keinen Login-Dialog; die App hat hier immer eine Szene.
            return ASPresentationAnchor(windowScene: scenes[0])
        }
    }
}
