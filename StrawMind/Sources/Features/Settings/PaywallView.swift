import SwiftUI
import StoreKit

/// StoreKit 2: Produkte laden, kaufen, Belege ans Backend schicken (store/verify).
@MainActor
@Observable
final class StoreManager {
    static let shared = StoreManager()
    static let productIds = ["plus", "pro", "business"].flatMap { ["strawmind.\($0).monthly", "strawmind.\($0).yearly"] }

    var products: [Product] = []
    var loaded = false
    var purchasing: String?
    var message: String?
    var error: String?
    private var listener: Task<Void, Never>?

    func start(app: AppModel) {
        guard listener == nil, !app.isDemo else { return }
        listener = Task { [weak self] in
            for await update in StoreKit.Transaction.updates {
                await self?.handle(update, app: app)
            }
        }
    }

    func load() async {
        do {
            products = try await Product.products(for: Self.productIds).sorted { $0.price < $1.price }
        } catch {
            self.error = "Abos konnten nicht geladen werden: \(error.localizedDescription)"
        }
        loaded = true
    }

    func product(plan: String, yearly: Bool) -> Product? {
        products.first { $0.id == "strawmind.\(plan).\(yearly ? "yearly" : "monthly")" }
    }

    func buy(_ product: Product, app: AppModel) async {
        purchasing = product.id
        error = nil
        message = nil
        defer { purchasing = nil }
        do {
            var options: Set<Product.PurchaseOption> = []
            if let t = app.me?.store?.account_token, let uuid = UUID(uuidString: t) { options.insert(.appAccountToken(uuid)) }
            switch try await product.purchase(options: options) {
            case .success(let result):
                await handle(result, app: app)
            case .pending:
                message = "Der Kauf wartet auf eine Bestätigung (z. B. durch Eltern)."
            case .userCancelled:
                break
            @unknown default:
                break
            }
        } catch {
            self.error = error.localizedDescription
        }
    }

    func restore(app: AppModel) async {
        error = nil
        message = nil
        do {
            try await AppStore.sync()
            var found = 0
            for await r in StoreKit.Transaction.currentEntitlements {
                found += 1
                await handle(r, app: app)
            }
            message = found == 0 ? "Keine aktiven Abos gefunden." : "Käufe wiederhergestellt."
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func handle(_ result: VerificationResult<StoreKit.Transaction>, app: AppModel) async {
        guard case .verified(let transaction) = result else {
            error = "Der Kauf konnte nicht bestätigt werden."
            return
        }
        do {
            let r = try await API.shared.call("store/verify", ["jws": result.jwsRepresentation])
            if r["active"].bool == true { message = "Dein Plan ist jetzt aktiv. Danke!" }
            await transaction.finish()
            await app.refreshMe()
        } catch {
            // Nicht abschließen: StoreKit liefert die Transaktion später erneut.
            self.error = error.localizedDescription
        }
    }
}

/// Abo-Seite.
struct PaywallView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @Environment(\.dismiss) private var dismiss
    @State private var store = StoreManager.shared
    @State private var yearly = true
    @State private var manage = false
    @State private var redeem = false

    private struct PlanInfo: Identifiable {
        var id: String
        var title: String
        var symbol: String
        var colors: [Color]
        var points: [String]
    }

    private let plans: [PlanInfo] = [
        PlanInfo(id: "plus", title: "Plus", symbol: "star.fill", colors: [Brand.candy, Brand.rose],
                 points: ["85 Einheiten pro Tag · 340 pro Woche", "StrawMind Pro freigeschaltet", "Videos und Sprachausgabe", "5 eigene Widgets", "3 Agenten gleichzeitig", "1 GB Cloud"]),
        PlanInfo(id: "pro", title: "Pro", symbol: "crown.fill", colors: [Brand.hotPink, Brand.magenta],
                 points: ["170 Einheiten pro Tag · 680 pro Woche", "StrawMind Ultra (stärkstes Modell)", "Musik und Podcasts", "20 eigene Widgets", "10 Agenten gleichzeitig", "5 GB Cloud"]),
        PlanInfo(id: "business", title: "Business", symbol: "building.2.fill", colors: [Brand.fuchsia, Brand.berry],
                 points: ["490 Einheiten pro Tag · 1.960 pro Woche", "Alle Modellstufen", "100 eigene Widgets", "25 Agenten gleichzeitig", "Einladungen für dein Team", "20 GB Cloud"]),
    ]

    var body: some View {
        NavigationStack {
            ZStack {
                StyleBackground()
                ScrollView {
                    VStack(spacing: Space.l) {
                        VStack(spacing: Space.s) {
                            StrawLogo(size: 64)
                            Text("Mehr StrawMind").font(.largeTitle.weight(.thin)).fontDesign(kit.titleDesign)
                            Text("Aktuell: \(app.planLabel)").font(.subheadline).foregroundStyle(kit.secondaryText)
                        }
                        .padding(.top, Space.m)

                        Picker("Zeitraum", selection: $yearly) {
                            Text("Monatlich").tag(false)
                            Text("Jährlich").tag(true)
                        }
                        .pickerStyle(.segmented)
                        .frame(maxWidth: 320)

                        if let e = store.error { Banner(kind: .error, text: e) }
                        if let m = store.message { Banner(kind: .success, text: m) }

                        ForEach(plans) { plan in card(plan) }

                        if store.loaded && store.products.isEmpty && !app.isDemo {
                            Banner(kind: .info, text: "Die Abos sind im App Store noch nicht freigeschaltet. Codes und Einladungen kannst du schon einlösen.")
                        }

                        VStack(spacing: Space.s) {
                            Button("Käufe wiederherstellen") { Task { await store.restore(app: app) } }
                            Button("Abo verwalten") { manage = true }
                            Button("Angebotscode einlösen") { redeem = true }
                        }
                        .buttonStyle(.glass)

                        Text("Abos verlängern sich automatisch, bis du sie mindestens 24 Stunden vor Ablauf in den iPhone-Einstellungen kündigst. Die Zahlung läuft über deine Apple-ID.")
                            .font(.caption).foregroundStyle(.secondary).multilineTextAlignment(.center)
                        HStack(spacing: Space.l) {
                            Link("Nutzungsbedingungen", destination: URL(string: "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/")!)
                            Link("Datenschutz", destination: API.baseURL.appendingPathComponent("datenschutz"))
                        }
                        .font(.caption)
                    }
                    .padding(Space.l)
                    .readableWidth(560)
                }
            }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button { dismiss() } label: { Image(systemName: "xmark") } } }
            .manageSubscriptionsSheet(isPresented: $manage)
            .offerCodeRedemption(isPresented: $redeem) { _ in Task { await app.refreshMe() } }
        }
        .task {
            store.start(app: app)
            if !app.isDemo && !store.loaded { await store.load() }
        }
    }

    private func card(_ plan: PlanInfo) -> some View {
        let product = store.product(plan: plan.id, yearly: yearly)
        let current = app.me?.account?.plan == plan.id
        let recommended = plan.id == "pro"
        return VStack(alignment: .leading, spacing: Space.m) {
            HStack {
                SymbolTile(symbol: plan.symbol, colors: plan.colors, size: 44)
                VStack(alignment: .leading, spacing: 2) {
                    Text(plan.title).font(.title3.weight(.thin)).fontDesign(kit.titleDesign)
                    if let product {
                        Text("\(product.displayPrice) / \(yearly ? "Jahr" : "Monat")").font(.subheadline).foregroundStyle(kit.secondaryText)
                    }
                }
                Spacer()
                if current { Text("Aktiv").font(.caption.weight(.thin)).padding(.horizontal, 10).padding(.vertical, 4).background(Brand.blush.opacity(0.6), in: Capsule()) }
            }
            VStack(alignment: .leading, spacing: 6) {
                ForEach(plan.points, id: \.self) { p in
                    Label(p, systemImage: "checkmark").font(.subheadline)
                }
            }
            if let product, !current {
                Button {
                    Task { await store.buy(product, app: app) }
                } label: {
                    HStack {
                        if store.purchasing == product.id { ProgressView() }
                        Text("\(plan.title) wählen").frame(maxWidth: .infinity)
                    }
                    .padding(.vertical, 4)
                }
                .buttonStyle(.glassProminent)
                .tint(plan.colors.first)
                .disabled(store.purchasing != nil)
            }
        }
        .padding(Space.l)
        .background {
            let shape = RoundedRectangle(cornerRadius: kit.cardRadius, style: .continuous)
            if recommended {
                shape.fill(Color.white).shadow(color: Brand.magenta.opacity(0.18), radius: 18, y: 6)
            } else {
                shape.fill(kit.cardFill)
            }
        }
        .overlay(alignment: .top) {
            if recommended {
                // „Empfohlen“-Umrandung: Logo-Verlauf (Gelb über Elfenbein und Hellrosa nach Pink) mit Abzeichen auf der Kante.
                ZStack(alignment: .top) {
                    RoundedRectangle(cornerRadius: kit.cardRadius, style: .continuous)
                        .strokeBorder(LinearGradient(colors: Brand.logoColors, startPoint: .topLeading, endPoint: .bottomTrailing), lineWidth: 2.5)
                    Label("Empfohlen", systemImage: "sparkles")
                        .font(.system(size: Pad.s(13), weight: .regular))
                        .foregroundStyle(.white)
                        .padding(.horizontal, Pad.s(12))
                        .frame(height: Pad.s(26))
                        .background(LinearGradient(colors: Brand.pinkColors, startPoint: .leading, endPoint: .trailing), in: Capsule())
                        .offset(y: -Pad.s(13))
                        .accessibilityLabel("Empfohlen")
                }
            }
        }
        .padding(.top, recommended ? Pad.s(13) : 0)
    }
}
