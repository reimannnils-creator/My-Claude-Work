import Foundation
import Emu

final class EmuBuf: GPUBuf {
    let contents: UnsafeMutableRawPointer
    let length: Int
    let owned: Bool
    init(length: Int) {
        contents = calloc(1, length)!
        self.length = length
        owned = true
    }
    init(pointer: UnsafeMutableRawPointer, length: Int) {
        contents = pointer
        self.length = length
        owned = false
    }
    deinit { if owned { free(contents) } }
}

final class EmuDevice: GPUDevice {
    var deviceName: String { "Emulator" }
    var maxBufferLength: Int
    var recommendedWorkingSet: Int { 1 << 32 }
    var dispatches = 0
    var supportsMatrixKernel: Bool
    init(maxBufferLength: Int = 1 << 40, matrix: Bool = true) { self.maxBufferLength = maxBufferLength; supportsMatrixKernel = matrix }
    func makeBuffer(length: Int) throws -> GPUBuf { EmuBuf(length: length) }
    func wrap(pointer: UnsafeMutableRawPointer, length: Int) -> GPUBuf? { EmuBuf(pointer: pointer, length: length) }
    func begin() throws {}
    func commit() throws {}
    func dispatch(_ k: GPUKernel, _ b: [GPUBinding], _ p: KParams, groups: (Int, Int, Int), threads: (Int, Int, Int)) {
        dispatches += 1
        var ptrs: [UnsafeMutableRawPointer?] = b.map { $0.buffer.contents + $0.offset }
        p.words.withUnsafeBytes { raw in
            ptrs.withUnsafeMutableBufferPointer { pb in
                emu_dispatch(Int32(k.rawValue), pb.baseAddress!, raw.baseAddress!, Int32(groups.0), Int32(groups.1), Int32(groups.2), Int32(threads.0), Int32(threads.1), Int32(threads.2))
            }
        }
    }
}
