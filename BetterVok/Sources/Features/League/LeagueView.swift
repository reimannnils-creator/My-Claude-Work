import SwiftUI

// ============================================================================
// Rangliste: eine einzige Liste für alle Geräte, in drei Ansichten (Gesamt, Monat, Woche). Keine Ligen.
// Jedes Gerät ist ein Konto. Es gibt keine Nachrichten und keinen Feed. Rahmen: Platz 1 Diamant, 2 Saphir, 3 Smaragd, sonst Gold;
// die letzten 5 bekommen keinen (nur bei mehr als 10 Einträgen).
// ============================================================================

@MainActor struct LeagueView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @State private var scope: BoardScope = .all

    private var ranking: RankingService { return services.ranking }

    var body: some View {
        let board = ranking.boards[scope]
        return ScrollView {
            VStack(spacing: 14) {
                head(board)
                BVSegmented(options: BoardScope.allCases.map { (value: $0, title: $0.title) }, selection: $scope)
                if let e = ranking.error, board == nil { NoticeCard(style: ranking.available ? .warn : .info, text: e) }
                if let b = board { list(b) } else if ranking.loading { loadingCard } else if !ranking.available { soonCard }
                frameCard
            }
            .padding(.horizontal, 16).padding(.top, 10).padding(.bottom, 24)
            .bvColumn(Theme.column)
        }
        .refreshable { await ranking.refresh() }
        .task { await ranking.refresh() }
    }

    // MARK: Kopf

    private var myXP: Int {
        return RankingRules.xp(scope, total: store.xp, days: store.dayXP, now: Date())
    }

    private func head(_ board: BoardData?) -> some View {
        let me = board?.me
        return VStack(spacing: 8) {
            ArtIcon.avatar(CharacterKind.allCases.firstIndex(of: store.profile.companion) ?? 0, 84)
                .rankFrame(store.frame(for: scope), size: 84)
            Text(store.profile.firstName.isEmpty ? "Spieler" : store.profile.firstName)
                .bvFont(24, .black, relativeTo: .title).foregroundStyle(Theme.eel).accessibilityAddTraits(.isHeader)
            HStack(spacing: 10) {
                if let m = me { Text("Platz \(m.rank)").bvFont(17, .black).foregroundStyle(Theme.blue)
                    .padding(.horizontal, 12).padding(.vertical, 6).background(Capsule().fill(Theme.blueL)) }
                Text("\(Fmt.n(myXP)) \(scope.unitText)").bvFont(17, .black).foregroundStyle(Theme.eel).monospacedDigit()
            }
            if let f = store.frame(for: scope) { RankFrameBadge(frame: f) }
        }
        .frame(maxWidth: .infinity)
    }

    // MARK: Liste

    private func list(_ b: BoardData) -> some View {
        VStack(spacing: 0) {
            if b.entries.isEmpty {
                Text("Noch niemand in dieser Liste.").bvFont(16, .bold).foregroundStyle(Theme.wolf).frame(maxWidth: .infinity, minHeight: 72)
            }
            ForEach(b.entries) { r in row(r) }
        }
        .padding(.vertical, 6)
        .background(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).strokeBorder(Theme.swan, lineWidth: Theme.border))
    }

    private func row(_ r: RankEntry) -> some View {
        return HStack(spacing: 14) {
            Group {
                if r.rank <= 3 { RankMedal(place: r.rank, size: 42) }
                else { Text("\(r.rank)").bvFont(17, .black).foregroundStyle(Theme.label) }
            }
            .frame(width: 34)
            ArtIcon.avatar(r.avatar, 48).rankFrame(r.frame, size: 48)
            Text(r.name + (r.me ? " (du)" : "")).bvFont(19, .black).foregroundStyle(r.me ? Theme.blue : Theme.eel).lineLimit(1).minimumScaleFactor(0.8)
            Spacer(minLength: 6)
            Text("\(Fmt.n(r.xp)) \(scope.unitText)").bvFont(17, .bold).foregroundStyle(r.me ? Theme.blue : Theme.label).monospacedDigit()
        }
        .padding(.horizontal, 16)
        .frame(minHeight: 72)
        .background(r.me ? Theme.blueL : Color.clear)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Platz \(r.rank): \(r.name), \(Fmt.n(r.xp)) XP" + (r.me ? ", das bist du" : "") + (r.frame.map { ", Rahmen \($0.title)" } ?? ""))
    }

    private var loadingCard: some View {
        HStack(spacing: 10) {
            ProgressView()
            Text("Rangliste wird geladen …").bvFont(16, .bold).foregroundStyle(Theme.wolf)
        }
        .frame(maxWidth: .infinity, minHeight: 90)
    }

    private var soonCard: some View {
        VStack(spacing: 6) {
            Text("Die Rangliste ist bald verfügbar.").bvFont(18, .heavy).foregroundStyle(Theme.ink)
            Text("Deine XP zählen schon: gesamt \(Fmt.n(store.xp)), diesen Monat \(Fmt.n(RankingRules.xp(.month, total: store.xp, days: store.dayXP, now: Date()))), diese Woche \(Fmt.n(RankingRules.xp(.week, total: store.xp, days: store.dayXP, now: Date()))).")
                .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
        }
        .padding(16).frame(maxWidth: .infinity)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.polar))
    }

    // MARK: Rahmen

    private var frameCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Dein Rahmen").bvFont(17, .heavy).foregroundStyle(Theme.ink)
            Text("Je Liste gibt es einen Rahmen: Platz 1 Diamant, Platz 2 Saphir, Platz 3 Smaragd, alle weiteren Gold. Die letzten 5 bekommen keinen. Wähle, welcher um dein Profilbild und dein App-Symbol erscheint.")
                .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)
            FlowLayout(spacing: 8, lineSpacing: 8) {
                BVChip(title: "Aus", selected: store.frameScope == nil) { store.frameScope = nil }
                ForEach(BoardScope.allCases) { s in
                    let f = store.frame(for: s)
                    BVChip(title: f.map { "\(s.title): \($0.title)" } ?? "\(s.title): keiner", selected: store.frameScope == s) {
                        if f == nil { router.toast("In dieser Liste hast du noch keinen Rahmen.") }
                        store.frameScope = s
                    }
                }
            }
            if let f = store.shownFrame {
                HStack(spacing: 14) {
                    ArtIcon.avatar(CharacterKind.allCases.firstIndex(of: store.profile.companion) ?? 0, 48).rankFrame(f, size: 48)
                    Image(AppIconChoice.standard.previewName).resizable().scaledToFit().frame(width: 48, height: 48)
                        .clipShape(RoundedRectangle(cornerRadius: 48 * 0.2237, style: .continuous))
                        .rankFrameIcon(f, size: 48)
                    Text("So sieht es aus.").bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                }
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.polar))
    }
}
