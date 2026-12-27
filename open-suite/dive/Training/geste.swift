
// Prüft ohne Dive und ohne Freigaben, ob macOS die nachgemachten Gesten als solche liest. Wird in dive.yml hinter „enum Fingers“ gehängt.
var bad = 0
func check(_ name: String, _ ok: Bool, _ more: String = "") { print(ok ? "ok      \(name)" : "FEHLER  \(name)  → \(more)"); if !ok { bad += 1 } }
let source = CGEventSource(stateID: .hidSystemState), spot = CGPoint(x: 200, y: 150)
let one = Fingers.pinch(0.05, .changed, at: spot, source).flatMap(NSEvent.init(cgEvent:))
check("macOS erkennt die Zwei-Finger-Geste", one?.type == .magnify, "\(String(describing: one))")
if let one, one.type == .magnify { check("mit richtigem Maß und Ablauf", abs(one.magnification - 0.05) < 0.001 && one.phase == .changed, "\(one.magnification) \(one.phase)") }
let wheel = Fingers.scroll(0, -40, .changed, at: spot, [], source).flatMap(NSEvent.init(cgEvent:))
check("macOS erkennt weiches Scrollen", wheel?.type == .scrollWheel && wheel?.hasPreciseScrollingDeltas == true && wheel?.phase == .changed && wheel?.scrollingDeltaY == -40, "\(String(describing: wheel))")
for factor in [2.0, 0.5] {
    let view = NSScrollView(frame: NSRect(x: 0, y: 0, width: 400, height: 300))
    view.allowsMagnification = true; view.minMagnification = 0.1; view.maxMagnification = 20
    view.documentView = NSView(frame: NSRect(x: 0, y: 0, width: 800, height: 600))
    for (part, phase) in [(0.0, Fingers.Phase.began)] + Fingers.parts(factor).map({ ($0, .changed) }) + [(0.0, .ended)] {
        if let e = Fingers.pinch(part, phase, at: spot, source).flatMap(NSEvent.init(cgEvent:)), e.type == .magnify { view.magnify(with: e) }
    }
    check("eine Bildansicht zoomt auf das \(factor)-Fache", abs(view.magnification - factor) < 0.1 * factor, "\(view.magnification)")
}
exit(bad == 0 ? 0 : 1)
