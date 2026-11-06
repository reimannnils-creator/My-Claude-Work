// MetalDevice.swift – echte Metal-Implementierung von GPUDevice.

#if canImport(Metal)
import Foundation
import Metal

final class MetalBuf: GPUBuf {
    let mtl: MTLBuffer
    init(_ b: MTLBuffer) { mtl = b }
    var contents: UnsafeMutableRawPointer { mtl.contents() }
    var length: Int { mtl.length }
}

final class MetalDevice: GPUDevice {
    let device: MTLDevice
    private let queue: MTLCommandQueue
    private var pipelines: [MTLComputePipelineState] = []
    private var mmPipeline: MTLComputePipelineState?
    /// Fehlertext, falls der optionale Matrix-Kernel nicht kompiliert werden konnte.
    private(set) var matrixNote: String?
    private var cmd: MTLCommandBuffer?
    private var enc: MTLComputeCommandEncoder?
    /// Kompilierzeit der Shader (Diagnose).
    private(set) var compileSeconds: Double = 0

    var deviceName: String { device.name }
    var maxBufferLength: Int { device.maxBufferLength }
    var recommendedWorkingSet: Int {
        if #available(iOS 16.0, macOS 13.0, *) { return Int(device.recommendedMaxWorkingSetSize) }
        return 0
    }

    init() throws {
        guard let d = MTLCreateSystemDefaultDevice() else { throw GPUError.noDevice }
        device = d
        guard let q = d.makeCommandQueue() else { throw GPUError.noDevice }
        queue = q
        let t0 = Date()
        let lib: MTLLibrary
        do {
            let opts = MTLCompileOptions()
            lib = try d.makeLibrary(source: MetalShaders.source, options: opts)
        } catch {
            throw GPUError.compile(error.localizedDescription)
        }
        for k in GPUKernel.core {
            guard let fn = lib.makeFunction(name: k.functionName) else {
                throw GPUError.compile("Kernel \(k.functionName) fehlt.")
            }
            do {
                let p = try d.makeComputePipelineState(function: fn)
                if p.maxTotalThreadsPerThreadgroup < 256 || p.threadExecutionWidth != 32 {
                    throw GPUError.compile("Kernel \(k.functionName): nur \(p.maxTotalThreadsPerThreadgroup) Threads / SIMD \(p.threadExecutionWidth).")
                }
                pipelines.append(p)
            } catch let e as GPUError {
                throw e
            } catch {
                throw GPUError.compile("\(k.functionName): \(error.localizedDescription)")
            }
        }
        // Optionaler, schneller Prefill-Kernel (Apple7+). Fehler hier sind nicht schlimm.
        if d.supportsFamily(.apple7) {
            do {
                let mmLib = try d.makeLibrary(source: MetalShaders.matrixSource, options: MTLCompileOptions())
                if let fn = mmLib.makeFunction(name: GPUKernel.matmulMM.functionName) {
                    let p = try d.makeComputePipelineState(function: fn)
                    if p.maxTotalThreadsPerThreadgroup >= 128 && p.threadExecutionWidth == 32 { mmPipeline = p }
                }
            } catch {
                matrixNote = error.localizedDescription
            }
        } else {
            matrixNote = "GPU-Familie unter Apple7"
        }
        compileSeconds = Date().timeIntervalSince(t0)
    }

    var supportsMatrixKernel: Bool { mmPipeline != nil }

    func makeBuffer(length: Int) throws -> GPUBuf {
        guard let b = device.makeBuffer(length: length, options: .storageModeShared) else {
            throw GPUError.allocation(length)
        }
        return MetalBuf(b)
    }

    func wrap(pointer: UnsafeMutableRawPointer, length: Int) -> GPUBuf? {
        guard length <= device.maxBufferLength else { return nil }
        guard let b = device.makeBuffer(bytesNoCopy: pointer, length: length, options: .storageModeShared, deallocator: nil) else { return nil }
        return MetalBuf(b)
    }

    func begin() throws {
        guard let c = queue.makeCommandBuffer(), let e = c.makeComputeCommandEncoder() else {
            throw GPUError.execution("Command-Buffer konnte nicht erzeugt werden.")
        }
        cmd = c
        enc = e
    }

    func dispatch(_ k: GPUKernel, _ b: [GPUBinding], _ p: KParams, groups: (Int, Int, Int), threads: (Int, Int, Int)) {
        guard let enc else { return }
        if k == .matmulMM {
            guard let mm = mmPipeline else { return }
            enc.setComputePipelineState(mm)
        } else {
            enc.setComputePipelineState(pipelines[k.rawValue])
        }
        for (i, bind) in b.enumerated() {
            if let mb = bind.buffer as? MetalBuf { enc.setBuffer(mb.mtl, offset: bind.offset, index: i) }
        }
        p.words.withUnsafeBytes { raw in
            enc.setBytes(raw.baseAddress!, length: raw.count, index: 5)
        }
        enc.dispatchThreadgroups(MTLSize(width: groups.0, height: groups.1, depth: groups.2),
                                 threadsPerThreadgroup: MTLSize(width: threads.0, height: threads.1, depth: threads.2))
    }

    func commit() throws {
        guard let cmd, let enc else { return }
        enc.endEncoding()
        cmd.commit()
        cmd.waitUntilCompleted()
        self.cmd = nil
        self.enc = nil
        if let e = cmd.error { throw GPUError.execution(e.localizedDescription) }
    }
}
#endif
