// GGMLTypes.swift – Quantisierungsformate der GGUF-Gewichte und
// CPU-Dequantisierung (Referenzimplementierung, auch für den CPU-Fallback).

import Foundation

enum GGMLType: UInt32, CaseIterable {
    case f32 = 0
    case f16 = 1
    case q4_0 = 2
    case q4_1 = 3
    case q5_0 = 6
    case q5_1 = 7
    case q8_0 = 8
    case q2_K = 10
    case q3_K = 11
    case q4_K = 12
    case q5_K = 13
    case q6_K = 14
    case iq4_nl = 20
    case iq4_xs = 23
    case bf16 = 30
    case unsupported = 0xFFFF_FFFF

    /// Werte pro Block.
    var blockSize: Int {
        switch self {
        case .f32, .f16, .bf16: return 1
        case .q4_0, .q4_1, .q5_0, .q5_1, .q8_0, .iq4_nl: return 32
        case .q2_K, .q3_K, .q4_K, .q5_K, .q6_K, .iq4_xs: return 256
        case .unsupported: return 1
        }
    }
    /// Bytes pro Block.
    var blockBytes: Int {
        switch self {
        case .f32: return 4
        case .f16, .bf16: return 2
        case .q4_0: return 18
        case .q4_1: return 20
        case .q5_0: return 22
        case .q5_1: return 24
        case .q8_0: return 34
        case .q2_K: return 84
        case .q3_K: return 110
        case .q4_K: return 144
        case .q5_K: return 176
        case .q6_K: return 210
        case .iq4_nl: return 18
        case .iq4_xs: return 136
        case .unsupported: return 0
        }
    }
    func rowBytes(_ n: Int) -> Int { n / blockSize * blockBytes }

    var name: String {
        switch self {
        case .f32: return "F32"
        case .f16: return "F16"
        case .bf16: return "BF16"
        case .q4_0: return "Q4_0"
        case .q4_1: return "Q4_1"
        case .q5_0: return "Q5_0"
        case .q5_1: return "Q5_1"
        case .q8_0: return "Q8_0"
        case .q2_K: return "Q2_K"
        case .q3_K: return "Q3_K"
        case .q4_K: return "Q4_K"
        case .q5_K: return "Q5_K"
        case .q6_K: return "Q6_K"
        case .iq4_nl: return "IQ4_NL"
        case .iq4_xs: return "IQ4_XS"
        case .unsupported: return "?"
        }
    }

    /// Kennung für die Metal-Kernel (muss zu den Shadern passen).
    var kernelID: UInt32 {
        switch self {
        case .f32: return 0
        case .f16: return 1
        case .q4_0: return 2
        case .q4_1: return 3
        case .q5_0: return 6
        case .q5_1: return 7
        case .q8_0: return 8
        case .q2_K: return 10
        case .q3_K: return 11
        case .q4_K: return 12
        case .q5_K: return 13
        case .q6_K: return 14
        case .iq4_nl: return 20
        case .iq4_xs: return 23
        case .bf16: return 30
        case .unsupported: return 999
        }
    }
}

@inline(__always) func halfToFloat(_ p: UnsafeRawPointer, _ offset: Int) -> Float {
    Float(Float16(bitPattern: p.loadUnaligned(fromByteOffset: offset, as: UInt16.self)))
}

@inline(__always) private func scaleMinK4(_ j: Int, _ q: UnsafePointer<UInt8>) -> (Float, Float) {
    if j < 4 {
        return (Float(q[j] & 63), Float(q[j + 4] & 63))
    } else {
        let d = (q[j + 4] & 0xF) | ((q[j - 4] >> 6) << 4)
        let m = (q[j + 4] >> 4) | ((q[j] >> 6) << 4)
        return (Float(d), Float(m))
    }
}

let iq4nlValues: [Int8] = [-127, -104, -83, -65, -49, -35, -22, -10, 1, 13, 25, 38, 53, 69, 89, 113]

enum Dequant {
    /// Dequantisiert `count` Werte (Vielfaches der Blockgröße) ab `src` nach `dst`.
    static func row(_ type: GGMLType, _ src: UnsafeRawPointer, _ dst: UnsafeMutablePointer<Float>, _ count: Int) {
        let bs = type.blockSize
        let bb = type.blockBytes
        let nb = count / bs
        switch type {
        case .f32:
            let s = src.assumingMemoryBound(to: Float.self)
            for i in 0..<count { dst[i] = s[i] }
        case .f16:
            for i in 0..<count { dst[i] = halfToFloat(src, i * 2) }
        case .bf16:
            for i in 0..<count {
                let b = UInt32(src.loadUnaligned(fromByteOffset: i * 2, as: UInt16.self))
                dst[i] = Float(bitPattern: b << 16)
            }
        default:
            for b in 0..<nb {
                block(type, src + b * bb, dst + b * bs)
            }
        }
    }

    /// Dequantisiert genau einen Block.
    static func block(_ type: GGMLType, _ p: UnsafeRawPointer, _ y: UnsafeMutablePointer<Float>) {
        let u = p.assumingMemoryBound(to: UInt8.self)
        switch type {
        case .q4_0:
            let d = halfToFloat(p, 0)
            let qs = u + 2
            for j in 0..<16 {
                y[j] = Float(Int(qs[j] & 0xF) - 8) * d
                y[j + 16] = Float(Int(qs[j] >> 4) - 8) * d
            }
        case .q4_1:
            let d = halfToFloat(p, 0)
            let m = halfToFloat(p, 2)
            let qs = u + 4
            for j in 0..<16 {
                y[j] = Float(qs[j] & 0xF) * d + m
                y[j + 16] = Float(qs[j] >> 4) * d + m
            }
        case .q5_0:
            let d = halfToFloat(p, 0)
            let qh = p.loadUnaligned(fromByteOffset: 2, as: UInt32.self).littleEndian
            let qs = u + 6
            for j in 0..<16 {
                let xh0 = UInt8(truncatingIfNeeded: ((qh >> UInt32(j)) << 4) & 0x10)
                let xh1 = UInt8(truncatingIfNeeded: (qh >> UInt32(j + 12)) & 0x10)
                y[j] = Float(Int((qs[j] & 0xF) | xh0) - 16) * d
                y[j + 16] = Float(Int((qs[j] >> 4) | xh1) - 16) * d
            }
        case .q5_1:
            let d = halfToFloat(p, 0)
            let m = halfToFloat(p, 2)
            let qh = p.loadUnaligned(fromByteOffset: 4, as: UInt32.self).littleEndian
            let qs = u + 8
            for j in 0..<16 {
                let xh0 = UInt8(truncatingIfNeeded: ((qh >> UInt32(j)) << 4) & 0x10)
                let xh1 = UInt8(truncatingIfNeeded: (qh >> UInt32(j + 12)) & 0x10)
                y[j] = Float((qs[j] & 0xF) | xh0) * d + m
                y[j + 16] = Float((qs[j] >> 4) | xh1) * d + m
            }
        case .q8_0:
            let d = halfToFloat(p, 0)
            let qs = (p + 2).assumingMemoryBound(to: Int8.self)
            for j in 0..<32 { y[j] = Float(qs[j]) * d }
        case .q2_K:
            let sc = u
            var q = u + 16
            let d = halfToFloat(p, 80)
            let dmin = halfToFloat(p, 82)
            var o = 0
            var isc = 0
            for _ in 0..<2 {
                var shift: UInt8 = 0
                for _ in 0..<4 {
                    var s = sc[isc]; isc += 1
                    var dl = d * Float(s & 0xF), ml = dmin * Float(s >> 4)
                    for l in 0..<16 { y[o] = dl * Float((q[l] >> shift) & 3) - ml; o += 1 }
                    s = sc[isc]; isc += 1
                    dl = d * Float(s & 0xF); ml = dmin * Float(s >> 4)
                    for l in 0..<16 { y[o] = dl * Float((q[l + 16] >> shift) & 3) - ml; o += 1 }
                    shift += 2
                }
                q += 32
            }
        case .q3_K:
            let hm = u
            var q = u + 32
            let rawScales = u + 96
            let dAll = halfToFloat(p, 108)
            var scales = [Int8](repeating: 0, count: 16)
            for i in 0..<16 {
                // 6-Bit-Skalen entpacken (low 4 Bits aus Byte i%8, high 2 Bits aus Byte 8+i%4)
                let low: UInt8 = i < 8 ? (rawScales[i] & 0xF) : (rawScales[i - 8] >> 4)
                let high: UInt8 = (rawScales[8 + (i % 4)] >> UInt8(2 * (i / 4))) & 3
                scales[i] = Int8(bitPattern: low | (high << 4))
            }
            var m: UInt8 = 1
            var o = 0
            var isc = 0
            for _ in 0..<2 {
                var shift: UInt8 = 0
                for _ in 0..<4 {
                    var dl = dAll * Float(Int(scales[isc]) - 32); isc += 1
                    for l in 0..<16 {
                        let v = Int((q[l] >> shift) & 3) - ((hm[l] & m) != 0 ? 0 : 4)
                        y[o] = dl * Float(v); o += 1
                    }
                    dl = dAll * Float(Int(scales[isc]) - 32); isc += 1
                    for l in 0..<16 {
                        let v = Int((q[l + 16] >> shift) & 3) - ((hm[l + 16] & m) != 0 ? 0 : 4)
                        y[o] = dl * Float(v); o += 1
                    }
                    shift += 2
                    m <<= 1
                }
                q += 32
            }
        case .q4_K:
            let d = halfToFloat(p, 0)
            let dmin = halfToFloat(p, 2)
            let sc = u + 4
            var q = u + 16
            var o = 0
            var isc = 0
            for _ in 0..<4 {
                let (s1, m1) = scaleMinK4(isc, sc)
                let (s2, m2) = scaleMinK4(isc + 1, sc)
                let d1 = d * s1, mm1 = dmin * m1, d2 = d * s2, mm2 = dmin * m2
                for l in 0..<32 { y[o + l] = d1 * Float(q[l] & 0xF) - mm1 }
                for l in 0..<32 { y[o + 32 + l] = d2 * Float(q[l] >> 4) - mm2 }
                q += 32; o += 64; isc += 2
            }
        case .q5_K:
            let d = halfToFloat(p, 0)
            let dmin = halfToFloat(p, 2)
            let sc = u + 4
            let qh = u + 16
            var ql = u + 48
            var o = 0
            var isc = 0
            var u1: UInt8 = 1, u2: UInt8 = 2
            for _ in 0..<4 {
                let (s1, m1) = scaleMinK4(isc, sc)
                let (s2, m2) = scaleMinK4(isc + 1, sc)
                let d1 = d * s1, mm1 = dmin * m1, d2 = d * s2, mm2 = dmin * m2
                for l in 0..<32 { y[o + l] = d1 * Float(Int(ql[l] & 0xF) + ((qh[l] & u1) != 0 ? 16 : 0)) - mm1 }
                for l in 0..<32 { y[o + 32 + l] = d2 * Float(Int(ql[l] >> 4) + ((qh[l] & u2) != 0 ? 16 : 0)) - mm2 }
                ql += 32; o += 64; isc += 2
                u1 = u1 &<< 2; u2 = u2 &<< 2
            }
        case .q6_K:
            var ql = u
            var qh = u + 128
            var sc = (p + 192).assumingMemoryBound(to: Int8.self)
            let d = halfToFloat(p, 208)
            var o = 0
            for _ in 0..<2 {
                for l in 0..<32 {
                    let isx = l / 16
                    let q1 = Int((ql[l] & 0xF) | (((qh[l] >> 0) & 3) << 4)) - 32
                    let q2 = Int((ql[l + 32] & 0xF) | (((qh[l] >> 2) & 3) << 4)) - 32
                    let q3 = Int((ql[l] >> 4) | (((qh[l] >> 4) & 3) << 4)) - 32
                    let q4 = Int((ql[l + 32] >> 4) | (((qh[l] >> 6) & 3) << 4)) - 32
                    y[o + l] = d * Float(sc[isx]) * Float(q1)
                    y[o + l + 32] = d * Float(sc[isx + 2]) * Float(q2)
                    y[o + l + 64] = d * Float(sc[isx + 4]) * Float(q3)
                    y[o + l + 96] = d * Float(sc[isx + 6]) * Float(q4)
                }
                o += 128; ql += 64; qh += 32; sc += 8
            }
        case .iq4_nl:
            let d = halfToFloat(p, 0)
            let qs = u + 2
            for j in 0..<16 {
                y[j] = d * Float(iq4nlValues[Int(qs[j] & 0xF)])
                y[j + 16] = d * Float(iq4nlValues[Int(qs[j] >> 4)])
            }
        case .iq4_xs:
            let d = halfToFloat(p, 0)
            let sh = UInt32(p.loadUnaligned(fromByteOffset: 2, as: UInt16.self).littleEndian)
            let sl = u + 4
            var qs = u + 8
            for ib in 0..<8 {
                let ls = Int((sl[ib / 2] >> UInt8(4 * (ib % 2))) & 0xF) | Int(((sh >> UInt32(2 * ib)) & 3) << 4)
                let dl = d * Float(ls - 32)
                for j in 0..<16 {
                    y[ib * 32 + j] = dl * Float(iq4nlValues[Int(qs[j] & 0xF)])
                    y[ib * 32 + j + 16] = dl * Float(iq4nlValues[Int(qs[j] >> 4)])
                }
                qs += 16
            }
        case .f32:
            y[0] = p.loadUnaligned(as: Float.self)
        case .f16:
            y[0] = halfToFloat(p, 0)
        case .bf16:
            y[0] = Float(bitPattern: UInt32(p.loadUnaligned(as: UInt16.self)) << 16)
        case .unsupported:
            y[0] = 0
        }
    }

    /// Skalarprodukt einer quantisierten Zeile mit einem Float-Vektor.
    static func dot(_ type: GGMLType, _ row: UnsafeRawPointer, _ x: UnsafePointer<Float>, _ n: Int, scratch: UnsafeMutablePointer<Float>) -> Float {
        switch type {
        case .f32:
            let w = row.assumingMemoryBound(to: Float.self)
            var s: Float = 0
            for i in 0..<n { s += w[i] * x[i] }
            return s
        case .q8_0:
            // schneller Pfad ohne Zwischenpuffer
            var s: Float = 0
            let nb = n / 32
            for b in 0..<nb {
                let bp = row + b * 34
                let d = halfToFloat(bp, 0)
                let qs = (bp + 2).assumingMemoryBound(to: Int8.self)
                let xb = x + b * 32
                var acc: Float = 0
                for j in 0..<32 { acc += Float(qs[j]) * xb[j] }
                s += acc * d
            }
            return s
        default:
            let bs = type.blockSize
            let bb = type.blockBytes
            let nb = n / bs
            var s: Float = 0
            for b in 0..<nb {
                block(type, row + b * bb, scratch)
                let xb = x + b * bs
                var acc: Float = 0
                for j in 0..<bs { acc += scratch[j] * xb[j] }
                s += acc
            }
            return s
        }
    }
}
