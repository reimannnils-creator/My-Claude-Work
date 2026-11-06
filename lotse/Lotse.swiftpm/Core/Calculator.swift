// Calculator.swift – sicherer Rechner für das Werkzeug „calculate“ (kein NSExpression,
// damit fehlerhafte Eingaben die App nicht abstürzen lassen).

import Foundation

enum Calculator {
    enum CalcError: Error, LocalizedError {
        case syntax(String)
        case unknown(String)
        case math(String)
        var errorDescription: String? {
            switch self {
            case .syntax(let s): return "Syntaxfehler: \(s)"
            case .unknown(let s): return "Unbekannt: \(s)"
            case .math(let s): return "Rechenfehler: \(s)"
            }
        }
    }

    static func evaluate(_ input: String) throws -> Double {
        var p = Parser(text: normalize(input))
        let v = try p.expression()
        p.skipSpaces()
        if !p.atEnd { throw CalcError.syntax("unerwartetes Zeichen bei „\(p.rest.prefix(8))“") }
        if v.isNaN { throw CalcError.math("Ergebnis ist keine Zahl") }
        return v
    }

    /// Formatiert ohne unnötige Nachkommastellen.
    static func format(_ v: Double) -> String {
        if v.isInfinite { return v > 0 ? "∞" : "-∞" }
        if v == v.rounded() && abs(v) < 1e15 { return String(Int64(v)) }
        var s = String(format: "%.10g", v)
        if s.contains("e") { return s }
        while s.contains(".") && (s.hasSuffix("0") || s.hasSuffix(".")) { s.removeLast() }
        return s
    }

    private static func normalize(_ s: String) -> String {
        var t = s.replacingOccurrences(of: "×", with: "*")
            .replacingOccurrences(of: "·", with: "*")
            .replacingOccurrences(of: "÷", with: "/")
            .replacingOccurrences(of: "−", with: "-")
            .replacingOccurrences(of: "π", with: "pi")
            .replacingOccurrences(of: "√", with: "sqrt")
            .replacingOccurrences(of: "**", with: "^")
        // deutsches Dezimalkomma: "3,5" -> "3.5", aber Funktionsargumente "max(1, 2)" bleiben
        var out = ""
        let chars = Array(t)
        for (i, c) in chars.enumerated() {
            if c == ",", i > 0, i < chars.count - 1, chars[i - 1].isNumber, chars[i + 1].isNumber {
                out.append(".")
            } else {
                out.append(c)
            }
        }
        t = out
        return t
    }

    private struct Parser {
        let chars: [Character]
        var i = 0
        init(text: String) { chars = Array(text) }
        var atEnd: Bool { i >= chars.count }
        var rest: String { String(chars[min(i, chars.count)...]) }

        mutating func skipSpaces() { while i < chars.count && chars[i].isWhitespace { i += 1 } }
        mutating func peek() -> Character? { skipSpaces(); return i < chars.count ? chars[i] : nil }
        mutating func eat(_ c: Character) -> Bool {
            if peek() == c { i += 1; return true }
            return false
        }

        mutating func expression() throws -> Double {
            var v = try term()
            while true {
                if eat("+") { v += try term() }
                else if eat("-") { v -= try term() }
                else { return v }
            }
        }

        mutating func term() throws -> Double {
            var v = try unary()
            while true {
                if eat("*") { v *= try unary() }
                else if eat("/") {
                    let d = try unary()
                    if d == 0 { throw CalcError.math("Division durch null") }
                    v /= d
                } else if eat("%") {
                    let d = try unary()
                    if d == 0 { throw CalcError.math("Modulo durch null") }
                    v = v.truncatingRemainder(dividingBy: d)
                } else if let c = peek(), c == "(" || c.isLetter {
                    v *= try power() // implizite Multiplikation: 2(3+4), 2pi
                } else { return v }
            }
        }

        mutating func unary() throws -> Double {
            if eat("-") { return -(try unary()) }
            if eat("+") { return try unary() }
            return try power()
        }

        mutating func power() throws -> Double {
            let base = try postfix()
            if eat("^") {
                let e = try unary()
                return pow(base, e)
            }
            return base
        }

        mutating func postfix() throws -> Double {
            var v = try primary()
            while eat("!") {
                if v < 0 || v != v.rounded() || v > 170 { throw CalcError.math("Fakultät nur für ganze Zahlen 0–170") }
                var r = 1.0
                var k = 2.0
                while k <= v { r *= k; k += 1 }
                v = r
            }
            return v
        }

        mutating func primary() throws -> Double {
            guard let c = peek() else { throw CalcError.syntax("Ausdruck endet zu früh") }
            if c == "(" {
                i += 1
                let v = try expression()
                if !eat(")") { throw CalcError.syntax("fehlende Klammer )") }
                return v
            }
            if c.isNumber || c == "." {
                var s = ""
                while i < chars.count && (chars[i].isNumber || chars[i] == ".") { s.append(chars[i]); i += 1 }
                if i < chars.count && (chars[i] == "e" || chars[i] == "E"), i + 1 < chars.count,
                   chars[i + 1].isNumber || ((chars[i + 1] == "-" || chars[i + 1] == "+") && i + 2 < chars.count && chars[i + 2].isNumber) {
                    s.append("e"); i += 1
                    if chars[i] == "-" || chars[i] == "+" { s.append(chars[i]); i += 1 }
                    while i < chars.count && chars[i].isNumber { s.append(chars[i]); i += 1 }
                }
                guard let v = Double(s) else { throw CalcError.syntax("ungültige Zahl \(s)") }
                return v
            }
            if c.isLetter {
                var name = ""
                while i < chars.count && (chars[i].isLetter || chars[i].isNumber) { name.append(chars[i]); i += 1 }
                let lname = name.lowercased()
                switch lname {
                case "pi": return Double.pi
                case "e": return M_E
                case "tau": return 2 * Double.pi
                default: break
                }
                guard eat("(") else { throw CalcError.unknown(name) }
                var args: [Double] = []
                if !eat(")") {
                    repeat { args.append(try expression()) } while eat(",") || eat(";")
                    if !eat(")") { throw CalcError.syntax("fehlende Klammer ) nach \(name)") }
                }
                return try call(lname, args)
            }
            throw CalcError.syntax("unerwartetes Zeichen „\(c)“")
        }

        func call(_ f: String, _ a: [Double]) throws -> Double {
            func one() throws -> Double {
                guard a.count == 1 else { throw CalcError.syntax("\(f) erwartet ein Argument") }
                return a[0]
            }
            switch f {
            case "sqrt", "wurzel":
                let x = try one()
                if x < 0 { throw CalcError.math("Wurzel aus negativer Zahl") }
                return x.squareRoot()
            case "cbrt": return cbrt(try one())
            case "abs", "betrag": return abs(try one())
            case "sin": return sin(try one())
            case "cos": return cos(try one())
            case "tan": return tan(try one())
            case "asin": return asin(try one())
            case "acos": return acos(try one())
            case "atan": return atan(try one())
            case "sinh": return sinh(try one())
            case "cosh": return cosh(try one())
            case "tanh": return tanh(try one())
            case "ln": return log(try one())
            case "log":
                if a.count == 2 { return log(a[0]) / log(a[1]) }
                return log10(try one())
            case "log2": return log2(try one())
            case "exp": return exp(try one())
            case "round", "runden":
                if a.count == 2 { let m = pow(10, a[1]); return (a[0] * m).rounded() / m }
                return (try one()).rounded()
            case "floor": return floor(try one())
            case "ceil": return ceil(try one())
            case "min": guard let m = a.min() else { throw CalcError.syntax("min ohne Werte") }; return m
            case "max": guard let m = a.max() else { throw CalcError.syntax("max ohne Werte") }; return m
            case "deg": return (try one()) * 180 / Double.pi
            case "rad": return (try one()) * Double.pi / 180
            case "pow": guard a.count == 2 else { throw CalcError.syntax("pow erwartet zwei Argumente") }; return pow(a[0], a[1])
            default: throw CalcError.unknown(f)
            }
        }
    }
}
