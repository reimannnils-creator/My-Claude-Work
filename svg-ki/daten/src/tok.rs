//! Tokensprache von alphart: jedes SVG wird eine Folge aus Ebenen (Farbe) und Formen.
//! Raster: 240 Einheiten, entspricht 24 px mit einer Nachkommastelle.
pub const FILL: u16 = 16;
pub const GRAD: u16 = 17;
pub const STROKE: u16 = 18; // runde Enden/Ecken
pub const STROKEB: u16 = 19; // gerade Enden, spitze Ecken
pub const CIRCLE: u16 = 20;
pub const ELLIPSE: u16 = 21;
pub const RECT: u16 = 22;
pub const M: u16 = 23;
pub const L: u16 = 24;
pub const C: u16 = 25;
pub const Z: u16 = 26;
pub const HOLE: u16 = 27; // naechste Form schneidet ein Loch in die vorige
pub const OP0: u16 = 28; // 28..=36 Deckkraft 0.1..0.9
pub const DIR0: u16 = 37; // 37..=44 Verlaufsrichtung, 45 radial
pub const CUR: u16 = 64; // currentColor
pub const PAL0: u16 = 65;
pub const N0: u16 = 384;
pub const NMIN: i32 = -8;
pub const NMAX: i32 = 248;
pub fn num(v: f32) -> u16 { N0 + ((v.round() as i32).clamp(NMIN, NMAX) - NMIN) as u16 }
pub fn val(t: u16) -> i32 { t as i32 - N0 as i32 + NMIN }

pub fn oklab(c: [u8; 3]) -> [f32; 3] {
    let f = |v: u8| { let v = v as f32 / 255.0; if v <= 0.04045 { v / 12.92 } else { ((v + 0.055) / 1.055).powf(2.4) } };
    let (r, g, b) = (f(c[0]), f(c[1]), f(c[2]));
    let l = (0.41222147 * r + 0.53633254 * g + 0.051445995 * b).cbrt();
    let m = (0.2119035 * r + 0.6806995 * g + 0.10739696 * b).cbrt();
    let s = (0.08830246 * r + 0.28171884 * g + 0.6299787 * b).cbrt();
    [0.21045426 * l + 0.7936178 * m - 0.004072047 * s, 1.9779985 * l - 2.4285922 * m + 0.4505937 * s, 0.025904037 * l + 0.78277177 * m - 0.80867577 * s]
}
fn from_oklab(o: [f32; 3]) -> Option<[u8; 3]> {
    let l = (o[0] + 0.39633778 * o[1] + 0.21580376 * o[2]).powi(3);
    let m = (o[0] - 0.105561346 * o[1] - 0.06385417 * o[2]).powi(3);
    let s = (o[0] - 0.08948418 * o[1] - 1.2914855 * o[2]).powi(3);
    let v = [4.0767417 * l - 3.3077116 * m + 0.23096994 * s, -1.268438 * l + 2.6097574 * m - 0.34131938 * s, -0.0041960863 * l - 0.7034186 * m + 1.7076147 * s];
    if v.iter().any(|x| *x < -0.002 || *x > 1.002) { return None; }
    let g = |v: f32| { let v = v.clamp(0.0, 1.0); let v = if v <= 0.0031308 { v * 12.92 } else { 1.055 * v.powf(1.0 / 2.4) - 0.055 }; (v * 255.0).round() as u8 };
    Some([g(v[0]), g(v[1]), g(v[2])])
}
/// Feste Palette: 16 Grautoene + 24 Farbtoene x 12 Helligkeits-/Saettigungsstufen.
pub fn palette() -> Vec<[u8; 3]> {
    let mut p: Vec<[u8; 3]> = (0..16).map(|i| [i * 17, i * 17, i * 17]).collect();
    let lc = [(0.27, 0.07), (0.36, 0.11), (0.46, 0.16), (0.46, 0.06), (0.56, 0.21), (0.62, 0.10), (0.65, 0.24), (0.72, 0.16), (0.80, 0.18), (0.80, 0.08), (0.88, 0.11), (0.95, 0.04)];
    for h in 0..24 {
        let a = (h as f32 * 15.0f32).to_radians();
        for (l, c) in lc {
            let mut c = c;
            loop { if let Some(v) = from_oklab([l, c * a.cos(), c * a.sin()]) { p.push(v); break; } c -= 0.004; }
        }
    }
    p
}
pub struct Pal { pub rgb: Vec<[u8; 3]>, lab: Vec<[f32; 3]> }
impl Pal {
    pub fn new() -> Self { let rgb = palette(); let lab = rgb.iter().map(|c| oklab(*c)).collect(); Pal { rgb, lab } }
    pub fn near(&self, c: [u8; 3]) -> u16 {
        let o = oklab(c);
        let d = |p: &[f32; 3]| (p[0] - o[0]).powi(2) + (p[1] - o[1]).powi(2) + (p[2] - o[2]).powi(2);
        let i = (0..self.lab.len()).min_by(|a, b| d(&self.lab[*a]).total_cmp(&d(&self.lab[*b]))).unwrap();
        PAL0 + i as u16
    }
    pub fn hex(&self, t: u16) -> String {
        if t == CUR { return "#010203".into(); }
        let c = self.rgb.get((t.saturating_sub(PAL0)) as usize).copied().unwrap_or([0, 0, 0]);
        format!("#{:02x}{:02x}{:02x}", c[0], c[1], c[2])
    }
}

/// Einfache Farbnamen, damit Beschreibungen stimmen.
pub fn farbname(c: [u8; 3]) -> usize {
    let o = oklab(c); let l = o[0]; let ch = (o[1] * o[1] + o[2] * o[2]).sqrt(); let h = o[2].atan2(o[1]).to_degrees().rem_euclid(360.0);
    if l < 0.22 || (l < 0.30 && ch < 0.04) { return 0; }
    if ch < 0.028 { return if l > 0.93 { 1 } else if l < 0.34 { 0 } else { 2 }; }
    if l > 0.965 && ch < 0.045 { return 1; }
    match h {
        x if x < 12.0 || x >= 345.0 => if l > 0.6 { 10 } else { 3 },
        x if x < 38.0 => if l > 0.74 { if ch < 0.09 && x > 28.0 { 12 } else { 10 } } else if l < 0.52 && ch < 0.12 { 11 } else { 3 },
        x if x < 80.0 => if l < 0.6 || (l < 0.68 && ch < 0.11) { 11 } else if ch < 0.085 { 12 } else { 4 },
        x if x < 112.0 => if l < 0.62 { 11 } else if ch < 0.07 { 12 } else { 5 },
        x if x < 165.0 => 6,
        x if x < 212.0 => 7,
        x if x < 280.0 => if l < 0.38 { 13 } else { 8 },
        x if x < 322.0 => 9,
        _ => if l > 0.55 { 10 } else { 9 },
    }
}

/// Tokens -> SVG-Text (240er-Raster), fuer die Kontrolle gegen das Original.
pub fn decode(t: &[u16], pal: &Pal) -> String {
    let mut out = String::from("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"240\" height=\"240\" viewBox=\"0 0 240 240\">");
    let (mut fill, mut stroke) = (String::new(), String::new());
    let mut i = 0; let mut gid = 0;
    let mut d = String::new(); let mut paint_open = false;
    let flush = |out: &mut String, d: &mut String, f: &str, s: &str| { if !d.is_empty() { out.push_str(&format!("<path fill-rule=\"evenodd\" {} {} d=\"{}\"/>", if f.is_empty() { "fill=\"none\"" } else { f }, s, d)); d.clear(); } };
    let mut hole = false;
    let g = |k: usize| t.get(k).map(|v| val(*v)).unwrap_or(0);
    while i < t.len() {
        match t[i] {
            FILL | GRAD | STROKE | STROKEB => {
                flush(&mut out, &mut d, &fill, &stroke);
                if !paint_open { fill.clear(); stroke.clear(); }
                paint_open = true;
                let k = t[i];
                let col = pal.hex(t[i + 1]); let mut op = 1.0; 
                if k == GRAD {
                    let c2 = pal.hex(t[i + 2]); let dir = t[i + 3] - DIR0; i += 4;
                    if t[i] >= OP0 && t[i] < DIR0 { op = (t[i] - OP0 + 1) as f32 / 10.0; i += 1; }
                    gid += 1;
                    let st = format!("<stop offset=\"0\" stop-color=\"{}\"/><stop offset=\"1\" stop-color=\"{}\"/>", col, c2);
                    if dir == 8 { out.push_str(&format!("<radialGradient id=\"g{}\">{}</radialGradient>", gid, st)); }
                    else { let a = (dir as f32 * 45.0).to_radians(); let (c, s) = (a.cos(), a.sin()); let m = 0.5 / c.abs().max(s.abs());
                        out.push_str(&format!("<linearGradient id=\"g{}\" x1=\"{:.3}\" y1=\"{:.3}\" x2=\"{:.3}\" y2=\"{:.3}\">{}</linearGradient>", gid, 0.5 - c * m, 0.5 - s * m, 0.5 + c * m, 0.5 + s * m, st)); }
                    fill = format!("fill=\"url(#g{})\" fill-opacity=\"{}\"", gid, op);
                } else {
                    i += 2;
                    if t[i] >= OP0 && t[i] < DIR0 { op = (t[i] - OP0 + 1) as f32 / 10.0; i += 1; }
                    if k == FILL { fill = format!("fill=\"{}\" fill-opacity=\"{}\"", col, op); }
                    else { let r = k == STROKE; stroke = format!("stroke=\"{}\" stroke-opacity=\"{}\" stroke-width=\"{}\" stroke-linecap=\"{}\" stroke-linejoin=\"{}\"", col, op, val(t[i]), if r { "round" } else { "butt" }, if r { "round" } else { "miter" }); i += 1; }
                }
                continue;
            }
            HOLE => { hole = true; i += 1; continue; }
            CIRCLE | ELLIPSE => {
                paint_open = false; if !hole { flush(&mut out, &mut d, &fill, &stroke); } hole = false;
                let (cx, cy, rx) = (g(i + 1), g(i + 2), g(i + 3)); let ry = if t[i] == ELLIPSE { g(i + 4) } else { rx };
                d.push_str(&format!("M{} {}a{} {} 0 1 1 {} 0a{} {} 0 1 1 {} 0Z", cx - rx, cy, rx, ry, 2 * rx, rx, ry, -2 * rx));
                i += if t[i] == ELLIPSE { 5 } else { 4 };
            }
            RECT => {
                paint_open = false; if !hole { flush(&mut out, &mut d, &fill, &stroke); } hole = false;
                let (x, y, w, h, r) = (g(i + 1), g(i + 2), g(i + 3), g(i + 4), g(i + 5)); let rr = (r as f32).min(w as f32 / 2.0).min(h as f32 / 2.0);
                let (fw, fh) = (w as f32 - 2.0 * rr, h as f32 - 2.0 * rr);
                d.push_str(&format!("M{} {}h{}a{rr} {rr} 0 0 1 {rr} {rr}v{}a{rr} {rr} 0 0 1 -{rr} {rr}h{}a{rr} {rr} 0 0 1 -{rr} -{rr}v{}a{rr} {rr} 0 0 1 {rr} -{rr}Z", x as f32 + rr, y, fw, fh, -fw, -fh));
                i += 6;
            }
            M => { paint_open = false; if !hole { flush(&mut out, &mut d, &fill, &stroke); } hole = false; d.push_str(&format!("M{} {}", g(i + 1), g(i + 2)));
                // Punkt: L auf dieselbe Stelle
                if t.get(i + 3) == Some(&L) && t.get(i + 4) == t.get(i + 1) && t.get(i + 5) == t.get(i + 2) { d.push_str("h.1"); i += 6; } else { i += 3; } }
            L => { d.push_str(&format!("L{} {}", g(i + 1), g(i + 2))); i += 3; }
            C => { d.push_str(&format!("C{} {} {} {} {} {}", g(i + 1), g(i + 2), g(i + 3), g(i + 4), g(i + 5), g(i + 6))); i += 7; }
            Z => { d.push('Z'); i += 1; }
            _ => { i += 1; }
        }
    }
    flush(&mut out, &mut d, &fill, &stroke);
    out.push_str("</svg>"); out
}
