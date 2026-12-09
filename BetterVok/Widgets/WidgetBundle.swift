import WidgetKit
import SwiftUI

// ============================================================================
// Einstieg der Widget-Erweiterung. Die Ansichten stehen in WidgetViews.swift
// (getrennt, damit sie für Simulator-Screenshots auch in die App eingebunden werden können, siehe bettervok-shots.yml).
// ============================================================================

@main
struct BetterVokWidgets: WidgetBundle {
    var body: some Widget {
        BVProgressWidget()
        BVReviewWidget()
        BVStreakNumberWidget()
        BVRingWidget()
        BVWeekWidget()
        BVWordsWidget()
    }
}
