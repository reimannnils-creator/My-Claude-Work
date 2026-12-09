import Foundation
import Combine
import StoreKit

// ============================================================================
// PlanService: Abos für Supervok und Maxvok über StoreKit 2.
//
// Produkte (in App Store Connect in EINER Abo-Gruppe anlegen; Maxvok höher einstufen als Supervok):
//   com.nilsreimann.bettervok.super.monthly   com.nilsreimann.bettervok.super.yearly
//   com.nilsreimann.bettervok.max.monthly     com.nilsreimann.bettervok.max.yearly
// Solange die Produkte im App Store nicht existieren, bleibt `products` leer. Die Oberfläche sagt das offen und bietet
// den 7-Tage-Testzugang an (AppStore.startTrial, rein lokal). Preise kommen immer von StoreKit, nie aus dem Code.
//
// Die gekaufte Stufe wird im Spielstand abgelegt (store.applyStorePlan), damit sie auch ohne Netz sofort da ist.
// Beim Start und bei jeder Transaktion prüft StoreKit sie neu (Transaction.currentEntitlements).
// ============================================================================

@MainActor
final class PlanService: ObservableObject {
    enum Period: String, CaseIterable, Identifiable {
        case month, year
        var id: String { return rawValue }
        var title: String { return self == .month ? "1 Monat" : "12 Monate" }
    }

    struct Entry {
        let plan: Plan
        let period: Period
        let productID: String
    }

    static let catalog: [Entry] = [
        Entry(plan: .superVok, period: .month, productID: "com.nilsreimann.bettervok.super.monthly"),
        Entry(plan: .superVok, period: .year, productID: "com.nilsreimann.bettervok.super.yearly"),
        Entry(plan: .maxVok, period: .month, productID: "com.nilsreimann.bettervok.max.monthly"),
        Entry(plan: .maxVok, period: .year, productID: "com.nilsreimann.bettervok.max.yearly")
    ]

    @Published private(set) var products: [String: Product] = [:]
    @Published private(set) var loading = false
    @Published private(set) var busy = false
    /// Letzte Meldung für die Oberfläche (Fehler oder Hinweis); nil = nichts.
    @Published var message: String? = nil
    /// Meldung, solange der App Store die Abo-Kennungen nicht kennt (der Upgrade-Bildschirm zeigt sie schon im Hinweis unter dem Knopf).
    static let notReady = "Der App Store kennt die Abos noch nicht."

    private weak var store: AppStore?
    private var listener: Task<Void, Never>? = nil

    init(store: AppStore) {
        self.store = store
        listener = Task { [weak self] in
            for await result in StoreKit.Transaction.updates {
                guard let self = self else { return }
                if case .verified(let t) = result {
                    await t.finish()
                    await self.refreshEntitlements()
                }
            }
        }
        Task { [weak self] in
            await self?.loadProducts()
            await self?.refreshEntitlements()
        }
    }

    deinit { listener?.cancel() }

    // MARK: Abfragen

    var storeReady: Bool { return !products.isEmpty }

    func product(_ plan: Plan, _ period: Period) -> Product? {
        guard let e = PlanService.catalog.first(where: { $0.plan == plan && $0.period == period }) else { return nil }
        return products[e.productID]
    }

    /// Preis als Text, wie ihn der App Store zeigt (nil = noch nicht geladen).
    func price(_ plan: Plan, _ period: Period) -> String? {
        return product(plan, period)?.displayPrice
    }

    /// Jahrespreis geteilt durch 12, im Währungsformat des Produkts (nil = nicht verfügbar).
    func perMonthOfYear(_ plan: Plan) -> String? {
        guard let p = product(plan, .year) else { return nil }
        let monthly = p.price / 12
        return monthly.formatted(p.priceFormatStyle)
    }

    // MARK: Laden

    func loadProducts() async {
        loading = true
        defer { loading = false }
        do {
            let ids = Set(PlanService.catalog.map { $0.productID })
            let list = try await Product.products(for: ids)
            var map: [String: Product] = [:]
            for p in list { map[p.id] = p }
            products = map
            if map.isEmpty { message = PlanService.notReady }
        } catch {
            message = "Die Preise konnten nicht geladen werden."
        }
    }

    // MARK: Kaufen

    func purchase(_ plan: Plan, _ period: Period) async {
        guard let product = product(plan, period) else {
            message = "Dieses Abo ist gerade nicht verfügbar."
            return
        }
        busy = true
        message = nil
        defer { busy = false }
        do {
            let result = try await product.purchase()
            switch result {
            case .success(let verification):
                switch verification {
                case .verified(let t):
                    await t.finish()
                    await refreshEntitlements()
                case .unverified:
                    message = "Der Kauf konnte nicht bestätigt werden."
                }
            case .userCancelled:
                break
            case .pending:
                message = "Der Kauf wartet noch auf eine Freigabe."
            @unknown default:
                break
            }
        } catch {
            message = "Der Kauf hat nicht geklappt. Versuch es später noch einmal."
        }
    }

    /// „Käufe wiederherstellen“ (nötig für die App-Store-Prüfung).
    func restore() async {
        busy = true
        message = nil
        defer { busy = false }
        do {
            try await StoreKit.AppStore.sync()
            await refreshEntitlements()
            if store?.plan == .free { message = "Es gibt keinen Kauf, den man wiederherstellen könnte." }
        } catch {
            message = "Wiederherstellen hat nicht geklappt."
        }
    }

    /// Liest die laufenden Berechtigungen und gibt dem Spielstand die höchste gekaufte Stufe.
    func refreshEntitlements() async {
        var best: Plan = .free
        // Signierte Transaktion des Max-Abos mit dem spätesten Ablauf: sie ist der Ausweis für das Max-Guthaben (MaxCloud).
        var maxToken = ""
        var maxExpiry = Date.distantPast
        for await result in StoreKit.Transaction.currentEntitlements {
            guard case .verified(let t) = result, t.revocationDate == nil else { continue }
            if let e = PlanService.catalog.first(where: { $0.productID == t.productID }) {
                if e.plan > best { best = e.plan }
                if e.plan == .maxVok, (t.expirationDate ?? Date.distantFuture) >= maxExpiry {
                    maxExpiry = t.expirationDate ?? Date.distantFuture
                    maxToken = result.jwsRepresentation
                }
            }
        }
        store?.applyStorePlan(best)
        MaxCloud.shared.setToken(maxToken)
        if !maxToken.isEmpty { await MaxCloud.shared.refreshUsage() }
    }
}
