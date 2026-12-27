//! Geometrie: Teilpfade, Formerkennung, Vereinheitlichung, Bezier-Anpassung.
use crate::tok::*;
pub type P = [f32; 2];
#[derive(Clone, Debug)]
pub struct Seg { pub a: P, pub c: Option<[P; 2]>, pub b: P }
#[derive(Clone, Debug)]
pub struct Sub { pub s: Vec<Seg>, pub closed: bool }
fn d(a: P, b: P) -> f32 { ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2)).sqrt() }
fn add(a: P, b: P) -> P { [a[0] + b[0], a[1] + b[1]] }
fn sub(a: P, b: P) -> P { [a[0] - b[0], a[1] - b[1]] }
fn mul(a: P, k: f32) -> P { [a[0] * k, a[1] * k] }
fn dot(a: P, b: P) -> f32 { a[0] * b[0] + a[1] * b[1] }
fn norm(a: P) -> P { let l = dot(a, a).sqrt(); if l < 1e-6 { [0.0, 0.0] } else { mul(a, 1.0 / l) } }
impl Seg {
    pub fn at(&self, t: f32) -> P {
        match self.c { None => add(mul(self.a, 1.0 - t), mul(self.b, t)),
            Some([p, q]) => { let u = 1.0 - t; add(add(mul(self.a, u * u * u), mul(p, 3.0 * u * u * t)), add(mul(q, 3.0 * u * t * t), mul(self.b, t * t * t))) } }
    }
    fn rev(&self) -> Seg { Seg { a: self.b, c: self.c.map(|[p, q]| [q, p]), b: self.a } }
    fn q(&self) -> Seg { let r = |p: P| [p[0].round(), p[1].round()]; Seg { a: r(self.a), c: self.c.map(|[p, q]| [r(p), r(q)]), b: r(self.b) } }
}
pub struct Info { pub poly: Vec<P>, pub bb: [f32; 4], pub area: f32, pub len: f32 }
impl Sub {
    pub fn info(&self) -> Info {
        let mut poly = vec![];
        for s in &self.s { if s.c.is_none() { let n = ((d(s.a, s.b) / 12.0) as usize).clamp(1, 8); for i in 0..n { poly.push(s.at(i as f32 / n as f32)); } } else { for i in 0..12 { poly.push(s.at(i as f32 / 12.0)); } } }
        if let Some(l) = self.s.last() { poly.push(l.b); }
        let mut bb = [1e9f32, 1e9, -1e9, -1e9]; let (mut ar, mut len) = (0.0, 0.0);
        for i in 0..poly.len() { let p = poly[i]; bb = [bb[0].min(p[0]), bb[1].min(p[1]), bb[2].max(p[0]), bb[3].max(p[1])]; let n = poly[(i + 1) % poly.len()]; ar += p[0] * n[1] - n[0] * p[1]; if i + 1 < poly.len() || self.closed { len += d(p, n); } }
        Info { poly, bb, area: ar / 2.0, len }
    }
    /// runden, leere Stuecke entfernen, gerade Kurven zu Linien, gleiche Linien verbinden
    pub fn clean(&self) -> Sub {
        let mut o: Vec<Seg> = vec![];
        let s: Vec<Seg> = self.s.iter().map(|s| s.q()).collect();
        for mut s in s {
            if let Some(l) = o.last() { s.a = l.b; }
            if let Some([p, q]) = s.c {
                if s.a == s.b && p == s.a && q == s.a { continue; }
                let v = sub(s.b, s.a); let l = dot(v, v).sqrt();
                if l > 0.5 { let n = [-v[1] / l, v[0] / l]; let (h1, h2) = (dot(sub(p, s.a), n).abs(), dot(sub(q, s.a), n).abs()); let (t1, t2) = (dot(sub(p, s.a), v) / (l * l), dot(sub(q, s.a), v) / (l * l));
                    if h1.max(h2) < 0.75 && t1 > -0.05 && t2 < 1.05 && t1 <= 1.05 && t2 >= -0.05 { s.c = None; } }
            } 
            if s.c.is_none() {
                if s.a == s.b { continue; }
                if let Some(l) = o.last_mut() { if l.c.is_none() { let (u, v) = (norm(sub(l.b, l.a)), norm(sub(s.b, s.a))); let w = sub(s.b, l.a); let n = norm(w); let dev = (dot(sub(l.b, l.a), [-n[1], n[0]])).abs(); if dot(u, v) > 0.9 && dev < 0.6 { l.b = s.b; continue; } } }
            }
            o.push(s);
        }
        Sub { s: o, closed: self.closed }
    }
    /// geschlossene Pfade: im Uhrzeigersinn, Start oben links. Offene: Start am oberen Ende.
    pub fn canon(&self) -> Sub {
        let mut s = self.s.clone(); if s.is_empty() { return self.clone(); }
        if self.closed {
            let (f, l) = (s[0].a, s[s.len() - 1].b);
            if f != l { s.push(Seg { a: l, c: None, b: f }); }
            if self.info().area < 0.0 { s = s.iter().rev().map(|x| x.rev()).collect(); }
            let k = (0..s.len()).min_by(|a, b| (s[*a].a[1], s[*a].a[0]).partial_cmp(&(s[*b].a[1], s[*b].a[0])).unwrap()).unwrap();
            s.rotate_left(k);
            let r = Sub { s, closed: true }.clean(); let mut s = r.s;
            if s.len() > 1 && s[s.len() - 1].c.is_none() { s.pop(); }
            Sub { s, closed: true }
        } else {
            let (f, l) = (s[0].a, s[s.len() - 1].b);
            if (l[1], l[0]) < (f[1], f[0]) { s = s.iter().rev().map(|x| x.rev()).collect(); }
            Sub { s, closed: false }
        }
    }
    pub fn emit(&self, i: &Info, out: &mut Vec<u16>) {
        if self.closed { if let Some(t) = shape(self, i) { out.extend(t); return; } }
        let c = self.clean().canon();
        if c.s.is_empty() { let p = i.poly[0]; let (x, y) = (num(p[0]), num(p[1])); out.extend([M, x, y, L, x, y]); return; }
        out.extend([M, num(c.s[0].a[0]), num(c.s[0].a[1])]);
        for s in &c.s { match s.c { None => out.extend([L, num(s.b[0]), num(s.b[1])]), Some([p, q]) => out.extend([C, num(p[0]), num(p[1]), num(q[0]), num(q[1]), num(s.b[0]), num(s.b[1])]) } }
        if c.closed { out.push(Z); }
    }
}
/// Erkennt echte Kreise, Ellipsen und (abgerundete) Rechtecke an der Geometrie.
fn shape(s: &Sub, i: &Info) -> Option<Vec<u16>> {
    let [x0, y0, x1, y1] = i.bb; let (w, h) = (x1 - x0, y1 - y0);
    if w < 3.0 || h < 3.0 { return None; }
    let (cx, cy) = ((x0 + x1) / 2.0, (y0 + y1) / 2.0); let pi = std::f32::consts::PI;
    let curves = s.s.iter().filter(|s| s.c.is_some()).count();
    if curves >= 2 {
        let (rx, ry) = (w / 2.0, h / 2.0); let m = rx.min(ry); let tol = 0.7f32.max(0.012 * m);
        let per = pi * (3.0 * (rx + ry) - ((3.0 * rx + ry) * (rx + 3.0 * ry)).sqrt());
        if (i.len / per - 1.0).abs() < 0.025 && i.poly.iter().all(|p| ((((p[0] - cx) / rx).powi(2) + ((p[1] - cy) / ry).powi(2)).sqrt() - 1.0).abs() * m < tol) {
            return Some(if (w - h).abs() < 1.2 { vec![CIRCLE, num(cx), num(cy), num((w + h) / 4.0)] } else { vec![ELLIPSE, num(cx), num(cy), num(rx), num(ry)] });
        }
    }
    let top: Vec<f32> = s.s.iter().flat_map(|s| [s.a, s.b]).filter(|p| (p[1] - y0).abs() < 0.35).map(|p| p[0]).collect();
    let r0 = top.iter().fold(1e9f32, |a, b| a.min(*b)) - x0;
    let m = w.min(h) / 2.0;
    for r in [r0, m] {
        if r < -0.1 || r > m + 0.6 { continue; } let r = r.clamp(0.0, m);
        if r > 0.6 && curves < 2 { continue; }
        let per = 2.0 * (w + h) - 8.0 * r + 2.0 * pi * r;
        if (i.len / per - 1.0).abs() > 0.02 { continue; }
        let sd = |p: &P| { let (qx, qy) = ((p[0] - cx).abs() - w / 2.0 + r, (p[1] - cy).abs() - h / 2.0 + r); (qx.max(0.0).powi(2) + qy.max(0.0).powi(2)).sqrt() + qx.max(qy).min(0.0) - r };
        if i.poly.iter().all(|p| sd(p).abs() < 0.8) {
            let (a, b) = (x0.round(), y0.round()); return Some(vec![RECT, num(a), num(b), num(x1.round() - a), num(y1.round() - b), num(r)]);
        }
    }
    None
}
pub fn inside(poly: &[P], p: P) -> bool {
    let mut c = false; let mut j = poly.len() - 1;
    for i in 0..poly.len() { let (a, b) = (poly[i], poly[j]); if (a[1] > p[1]) != (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0] { c = !c; } j = i; }
    c
}
/// Teilt eine Fuellung in Ebenen: jede Aussenkontur mit ihren Loechern.
pub fn layers(subs: &[(Sub, Info)], evenodd: bool) -> Vec<Vec<usize>> {
    let n = subs.len(); let mut par: Vec<Vec<usize>> = vec![vec![]; n];
    for a in 0..n { for b in 0..n { if a == b { continue; } let (ia, ib) = (&subs[a].1, &subs[b].1);
        if ib.area.abs() <= ia.area.abs() || ia.bb[0] < ib.bb[0] - 0.6 || ia.bb[1] < ib.bb[1] - 0.6 || ia.bb[2] > ib.bb[2] + 0.6 || ia.bb[3] > ib.bb[3] + 0.6 { continue; }
        let k = ia.poly.iter().filter(|p| inside(&ib.poly, **p)).count(); if k * 10 >= ia.poly.len() * 8 { par[a].push(b); } } }
    let sg = |i: usize| if subs[i].1.area >= 0.0 { 1i32 } else { -1 };
    let st = |i: usize| -> (bool, bool) { if evenodd { (par[i].len() % 2 == 1, par[i].len() % 2 == 0) } else { let w: i32 = par[i].iter().map(|p| sg(*p)).sum(); (w != 0, w + sg(i) != 0) } };
    let states: Vec<_> = (0..n).map(st).collect();
    let mut out: Vec<Vec<usize>> = vec![]; let mut own = vec![usize::MAX; n];
    for i in 0..n { if !states[i].0 && states[i].1 { own[i] = out.len(); out.push(vec![i]); } }
    for i in 0..n { if states[i].0 && !states[i].1 {
        // Loch gehoert zur kleinsten umgebenden Aussenkontur
        if let Some(p) = par[i].iter().filter(|p| own[**p] != usize::MAX).min_by(|a, b| subs[**a].1.area.abs().total_cmp(&subs[**b].1.area.abs())) { out[own[*p]].push(i); }
    } }
    out
}

// ---------- Bezier-Anpassung fuer Skizzenstriche (nach Schneider) ----------
fn bez(b: &[P; 4], t: f32) -> P { Seg { a: b[0], c: Some([b[1], b[2]]), b: b[3] }.at(t) }
fn gen(p: &[P], u: &[f32], t1: P, t2: P) -> [P; 4] {
    let (f, l) = (p[0], p[p.len() - 1]); let mut c = [[0.0f32; 2]; 2]; let mut x = [0.0f32; 2];
    for (i, &t) in u.iter().enumerate() {
        let v = 1.0 - t; let (b0, b1, b2, b3) = (v * v * v, 3.0 * t * v * v, 3.0 * t * t * v, t * t * t);
        let (a1, a2) = (mul(t1, b1), mul(t2, b2));
        c[0][0] += dot(a1, a1); c[0][1] += dot(a1, a2); c[1][1] += dot(a2, a2);
        let q = sub(p[i], add(mul(f, b0 + b1), mul(l, b2 + b3))); x[0] += dot(a1, q); x[1] += dot(a2, q);
    }
    let det = c[0][0] * c[1][1] - c[0][1] * c[0][1]; let seg = d(f, l);
    let (mut a, mut b) = if det.abs() < 1e-6 { (0.0, 0.0) } else { ((x[0] * c[1][1] - x[1] * c[0][1]) / det, (c[0][0] * x[1] - c[0][1] * x[0]) / det) };
    if a < 0.02 * seg || b < 0.02 * seg || a > 4.0 * seg + 60.0 || b > 4.0 * seg + 60.0 { a = seg / 3.0; b = a; }
    [f, add(f, mul(t1, a)), add(l, mul(t2, b)), l]
}
fn fit_rec(p: &[P], t1: P, t2: P, err: f32, out: &mut Vec<Seg>, depth: u32) {
    let n = p.len();
    if n == 2 { let k = d(p[0], p[1]) / 3.0; out.push(Seg { a: p[0], c: Some([add(p[0], mul(t1, k)), add(p[1], mul(t2, k))]), b: p[1] }); return; }
    let mut u = vec![0.0f32; n]; for i in 1..n { u[i] = u[i - 1] + d(p[i], p[i - 1]); } let t = u[n - 1].max(1e-6); for v in u.iter_mut() { *v /= t; }
    let mut b = gen(p, &u, t1, t2); let mut best = (0.0, n / 2);
    for it in 0..5 {
        best = (0.0, n / 2); for i in 1..n - 1 { let e = d(bez(&b, u[i]), p[i]); if e > best.0 { best = (e, i); } }
        if best.0 < err { out.push(Seg { a: b[0], c: Some([b[1], b[2]]), b: b[3] }); return; }
        if best.0 > err * 4.0 || it == 4 { break; }
        for i in 1..n - 1 { // Newton-Schritt
            let t = u[i]; let v = 1.0 - t; let q = sub(bez(&b, t), p[i]);
            let d1 = add(add(mul(sub(b[1], b[0]), 3.0 * v * v), mul(sub(b[2], b[1]), 6.0 * v * t)), mul(sub(b[3], b[2]), 3.0 * t * t));
            let d2 = add(mul(add(sub(b[2], mul(b[1], 2.0)), b[0]), 6.0 * v), mul(add(sub(b[3], mul(b[2], 2.0)), b[1]), 6.0 * t));
            let den = dot(d1, d1) + dot(q, d2); if den.abs() > 1e-6 { u[i] = (t - dot(q, d1) / den).clamp(0.0, 1.0); }
        }
        b = gen(p, &u, t1, t2);
    }
    let k = best.1.clamp(1, n - 2); if depth > 24 { out.push(Seg { a: p[0], c: None, b: p[n - 1] }); return; }
    let mut tc = norm(sub(p[k - 1], p[k + 1])); if tc == [0.0, 0.0] { tc = norm(sub(p[k - 1], p[k])); }
    fit_rec(&p[..=k], t1, tc, err, out, depth + 1); fit_rec(&p[k..], mul(tc, -1.0), t2, err, out, depth + 1);
}
/// Polylinie -> wenige weiche Kurven; echte Ecken bleiben Ecken.
pub fn fit(p: &[P], err: f32, corner: f32) -> Sub {
    let mut q: Vec<P> = vec![]; for &x in p { if q.last().map_or(true, |l| d(*l, x) > 0.7) { q.push(x); } }
    if q.len() < 2 { let a = p[0]; return Sub { s: vec![Seg { a, c: None, b: a }], closed: false }; }
    let mut cuts = vec![0]; for i in 1..q.len() - 1 { if dot(norm(sub(q[i], q[i - 1])), norm(sub(q[i + 1], q[i]))) < corner.to_radians().cos() { cuts.push(i); } } cuts.push(q.len() - 1);
    let mut out = vec![];
    for w in cuts.windows(2) {
        let r = &q[w[0]..=w[1]];
        if r.len() == 2 { out.push(Seg { a: r[0], c: None, b: r[1] }); continue; }
        // Catmull-Rom verdichten, damit die Anpassung der gemeinten Rundung folgt
        let g = |i: i32| -> P { if i < 0 { sub(mul(r[0], 2.0), r[1]) } else if i as usize >= r.len() { sub(mul(r[r.len() - 1], 2.0), r[r.len() - 2]) } else { r[i as usize] } };
        let mut z = vec![r[0]];
        for i in 0..r.len() - 1 { let (a, b, c, e) = (g(i as i32 - 1), r[i], r[i + 1], g(i as i32 + 2)); let l = d(b, c); let n = ((l / 5.0) as usize).clamp(1, 24);
            let (m1, m2) = (mul(norm(sub(c, a)), l), mul(norm(sub(e, b)), l));
            for k in 1..=n { z.push(Seg { a: b, c: Some([add(b, mul(m1, 0.333)), sub(c, mul(m2, 0.333))]), b: c }.at(k as f32 / n as f32)); } }
        let n = z.len(); let (ka, kb) = (2.min(n - 1), n - 1 - 2.min(n - 1));
        fit_rec(&z, norm(sub(z[ka], z[0])), norm(sub(z[kb], z[n - 1])), err, &mut out, 0);
    }
    Sub { s: out, closed: false }
}
