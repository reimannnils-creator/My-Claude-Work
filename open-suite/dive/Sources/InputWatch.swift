import AppKit
import os

/// Achtet auf 3× Esc, auf dein Touchpad und, solange etwas gemalt ist, auf die Löschen-Taste. Läuft auf einem eigenen Thread,
/// damit der Stopp auch dann sofort greift, wenn die App gerade rechnet.
final class InputWatch: @unchecked Sendable {
    var onTripleEsc: () -> Void = {}
    /// Neue Berührung oder echte Mausbewegung. Kommt vom Hintergrund-Thread.
    var onTouch: () -> Void = {}
    var onClick: (CGPoint) -> Void = { _ in }
    /// Löschen-Taste: `takeDrawing` sagt, ob etwas Gemaltes da ist. Nur dann gehört der Druck Dive.
    var takeDrawing: () -> Bool = { false }
    var onErase: () -> Void = {}
    private var erasing = false     // Taste liegt nach dem Wegwischen noch unten

    private var tap: CFMachPort?
    private var thread: Thread?
    private var escTimes: [UInt64] = []
    private let pad = Trackpad()

    private struct Guarding { var on = false; var ignoreMovesUntil: UInt64 = 0; var waitForLift = false }
    private let guarding = OSAllocatedUnfairLock(initialState: Guarding())

    var padCount: Int { pad.deviceCount }
    var isRunning: Bool { tap.map { CGEvent.tapIsEnabled(tap: $0) } ?? false }

    /// Braucht die Freigabe „Bedienungshilfen“. Gibt false zurück, solange sie fehlt.
    @discardableResult
    func start() -> Bool {
        if tap != nil { return true }
        let kinds: [CGEventType] = [.keyDown, .mouseMoved, .leftMouseDown, .rightMouseDown,
                                    .leftMouseDragged, .rightMouseDragged, .scrollWheel]
        let mask = kinds.reduce(CGEventMask(0)) { $0 | (1 << $1.rawValue) }
        let me = Unmanaged.passUnretained(self).toOpaque()
        guard let port = CGEvent.tapCreate(
            tap: .cgSessionEventTap, place: .headInsertEventTap, options: .defaultTap,
            eventsOfInterest: mask,
            callback: { _, type, event, ref in
                // Nie verändern. Verschluckt wird nur die Löschen-Taste, die gerade Gemaltes wegwischt.
                if let ref, Unmanaged<InputWatch>.fromOpaque(ref).takeUnretainedValue().seen(type, event) { return nil }
                return Unmanaged.passUnretained(event)
            }, userInfo: me)
        else { return false }
        tap = port
        let t = Thread { [port] in
            let src = CFMachPortCreateRunLoopSource(nil, port, 0)
            CFRunLoopAddSource(CFRunLoopGetCurrent(), src, .commonModes)
            CGEvent.tapEnable(tap: port, enable: true)
            CFRunLoopRun()
        }
        t.name = "Dive Eingabe"
        t.qualityOfService = .userInteractive
        t.start()
        thread = t
        pad.onDown = { [weak self] in self?.fingerDown() }
        pad.onLift = { [weak self] in self?.guarding.withLock { $0.waitForLift = false } }
        return true
    }

    /// Während die App offen ist, hört sie auch auf bloßes Berühren.
    func watchTrackpad(_ on: Bool) { on ? pad.start() : pad.stop() }

    /// Scharf schalten, sobald Dive arbeitet. Nach einem Klick zum Fortsetzen
    /// liegt der Finger noch auf: bis er abhebt, zählt sein Zittern nicht.
    func arm(afterClick: Bool) {
        let now = DispatchTime.now().uptimeNanoseconds
        guarding.withLock {
            $0.on = true
            $0.waitForLift = afterClick && pad.isTouched
            $0.ignoreMovesUntil = now + (afterClick ? 350_000_000 : 0)
        }
    }
    func disarm() { guarding.withLock { $0.on = false } }

    private func fingerDown() {
        let now = DispatchTime.now().uptimeNanoseconds
        let fire = guarding.withLock { g -> Bool in
            guard g.on, now >= g.ignoreMovesUntil else { return false }
            g.on = false
            return true
        }
        if fire { onTouch() }
    }

    /// true: Das Ereignis war nur für Dive.
    @discardableResult
    func seen(_ type: CGEventType, _ event: CGEvent) -> Bool {
        if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput {
            if let tap { CGEvent.tapEnable(tap: tap, enable: true) }
            return false
        }
        if event.getIntegerValueField(.eventSourceUserData) == ownEventMark { return false }

        if type == .keyDown {
            // Von Tasten wird nur geprüft, ob es Esc oder Löschen ist. Nichts wird gespeichert.
            let key = event.getIntegerValueField(.keyboardEventKeycode), again = event.getIntegerValueField(.keyboardEventAutorepeat) != 0
            guard key == 53 else { escTimes.removeAll(); return erase(key, again, event.flags) }
            if !again, escPressed(at: DispatchTime.now().uptimeNanoseconds) { onTripleEsc() }
            return false
        }
        if type == .leftMouseDown { onClick(event.location) }
        let now = DispatchTime.now().uptimeNanoseconds
        let fire = guarding.withLock { g -> Bool in
            guard g.on, !g.waitForLift, now >= g.ignoreMovesUntil else { return false }
            g.on = false
            return true
        }
        if fire { onTouch() }
        return false
    }

    /// Einmal Löschen wischt alles Gemalte weg, ohne in der App darunter etwas zu löschen.
    /// Bleibt die Taste unten, zählen auch ihre Wiederholungen nicht. ⌘⌫ und Co. gehen immer durch.
    private func erase(_ key: Int64, _ again: Bool, _ flags: CGEventFlags) -> Bool {
        guard key == 51 || key == 117, flags.isDisjoint(with: [.maskCommand, .maskControl, .maskAlternate]) else { erasing = false; return false }
        if again { return erasing }
        erasing = takeDrawing()
        if erasing { onErase() }
        return erasing
    }

    /// Drei Esc innerhalb von 0,9 Sekunden.
    func escPressed(at now: UInt64) -> Bool {
        escTimes = escTimes.filter { now - $0 < 900_000_000 } + [now]
        guard escTimes.count >= 3 else { return false }
        escTimes.removeAll()
        return true
    }
}

// MARK: - Touchpad

/// Nur macOS selbst weiß, ob ein Finger bloß aufliegt. Diese Auskunft gibt es
/// über das Apple-Framework MultitouchSupport. Fehlt es, bleibt der Schutz
/// über echte Mausbewegungen, Klicks und Scrollen.
private nonisolated(unsafe) var activePad: Trackpad?
private typealias PadCallback = @convention(c) (UnsafeMutableRawPointer?, UnsafeMutableRawPointer?, Int32, Double, Int32) -> Int32
/// Ein einziger Zeiger für An- und Abmelden, sonst greift das Abmelden nicht.
private let padCallback: PadCallback = { _, fingers, count, _, _ in
    activePad?.frame(fingers, Int(count))
    return 0
}

final class Trackpad: @unchecked Sendable {
    var onDown: () -> Void = {}
    var onLift: () -> Void = {}
    private typealias CreateList = @convention(c) () -> Unmanaged<CFArray>?
    private typealias Register = @convention(c) (UnsafeRawPointer, PadCallback) -> Void
    private typealias Start = @convention(c) (UnsafeRawPointer, Int32) -> Int32
    private typealias Stop = @convention(c) (UnsafeRawPointer) -> Int32

    private let lib = dlopen("/System/Library/PrivateFrameworks/MultitouchSupport.framework/MultitouchSupport", RTLD_NOW)
    private var devices: CFArray?
    private let touched = OSAllocatedUnfairLock(initialState: false)
    var isTouched: Bool { touched.withLock { $0 } }
    var deviceCount: Int { devices.map { CFArrayGetCount($0) } ?? 0 }

    private func fn<T>(_ name: String, as: T.Type) -> T? {
        guard let lib, let s = dlsym(lib, name) else { return nil }
        return unsafeBitCast(s, to: T.self)
    }

    func start() {
        stop()
        guard let list = fn("MTDeviceCreateList", as: CreateList.self)?()?.takeRetainedValue(),
              let register = fn("MTRegisterContactFrameCallback", as: Register.self),
              let run = fn("MTDeviceStart", as: Start.self) else { return }
        devices = list
        activePad = self
        for i in 0..<CFArrayGetCount(list) {
            guard let d = CFArrayGetValueAtIndex(list, i) else { continue }
            register(d, padCallback)
            _ = run(d, 0)
        }
    }

    func stop() {
        guard let list = devices else { return }
        if let unregister = fn("MTUnregisterContactFrameCallback", as: Register.self),
           let halt = fn("MTDeviceStop", as: Stop.self) {
            for i in 0..<CFArrayGetCount(list) {
                guard let d = CFArrayGetValueAtIndex(list, i) else { continue }
                unregister(d, padCallback)
                _ = halt(d)
            }
        }
        devices = nil
        activePad = nil
        touched.withLock { $0 = false }
    }

    fileprivate func frame(_ fingers: UnsafeMutableRawPointer?, _ count: Int) {
        var down = count > 0
        if count == 1, let f = fingers {
            // Zustand des Fingers: 3 = setzt auf, 4 = liegt auf. Schweben zählt nicht.
            let state = f.load(fromByteOffset: 20, as: Int32.self)
            if (0...7).contains(state) { down = state == 3 || state == 4 }
        }
        let isDown = down
        let change = touched.withLock { was -> Int in
            defer { was = isDown }
            return was == isDown ? 0 : (isDown ? 1 : -1)
        }
        if change == 1 { onDown() } else if change == -1 { onLift() }
    }
}
