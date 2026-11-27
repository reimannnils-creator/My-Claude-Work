import SwiftUI

// ============================================================================
// Lernpfad: Schritte eines Kurses (learn.js stepsOf). Lektionen, Test und in jeder Einheit mit mindestens
// 2 Lektionen eine Truhe nach der halben Strecke. Truhen sperren nichts: „dran“ ist immer die erste offene Lektion.
// ============================================================================

struct PathStep: Identifiable, Equatable {
    var id: String
    var unit: CourseUnit
    var unitIndex: Int
    var k: Int                 // Knotenindex in der Einheit (bei Truhen: Knoten, hinter dem sie liegt)
    var test = false
    var done = false
    var chest = false
    var rarity: ChestRarity = .wald
    var ready = false
    var open = false
    var chunkCount = 0
}

@MainActor
enum PathModel {
    static func steps(for course: Course, store: AppStore) -> [PathStep] {
        var all: [PathStep] = []
        for (i, u) in course.units.enumerated() {
            let tot = store.nodeTotal(of: u)
            let pr = min(store.unitStat(u).n, tot)
            let tl = store.chunks(of: u).count
            let mid = Chests.midNode(chunkCount: tl) ?? -1
            var k = 0
            while k < tot {
                all.append(PathStep(id: "\(u.id)-\(k)", unit: u, unitIndex: i, k: k, test: k == tl && tot > tl, done: k < pr, chunkCount: tl))
                if k == mid {
                    let open = store.isChestOpened(unitID: u.id, node: mid)
                    all.append(PathStep(id: "\(u.id)-chest", unit: u, unitIndex: i, k: mid, done: open, chest: true,
                                        rarity: store.chestRarity(unitID: u.id, node: mid), ready: pr > mid, open: open, chunkCount: tl))
                }
                k += 1
            }
        }
        return all
    }

    /// Index der ersten offenen Lektion (nicht Truhe, nicht erledigt) oder -1.
    static func currentIndex(_ all: [PathStep]) -> Int {
        return all.firstIndex(where: { !$0.chest && !$0.done }) ?? -1
    }

    static let perPage = 6
    static let wx: [Double] = [50, 67, 62, 38, 33, 49]
    static let wy: [Double] = [20, 34, 48, 62, 76, 90]
}
