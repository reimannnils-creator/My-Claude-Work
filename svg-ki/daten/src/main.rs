//! kurve-daten: macht aus SVG-Dateien, Skizzen und Schriftzeichen gepruefte Token-Folgen.
//!   kurve-daten iconify AUS set1.json set2.json ...
//!   kurve-daten jsonl   AUS QUELLE < zeilen.jsonl      ({"id":..,"svg":..})
//!   kurve-daten skizzen AUS PRO_KLASSE a.ndjson ...
//!   kurve-daten misch A|B DATENORDNER SEED [PIXEL] [MAX] [val]
//!   kurve-daten zaehle DATENORDNER              (wie viele Varianten sind gueltig und verschieden?)
//!   kurve-daten palette
mod geo; mod misch; mod tok;
use geo::*; use rayon::prelude::*; use resvg::{tiny_skia, usvg}; use serde_json::{json, Value};
use std::{collections::hash_map::DefaultHasher, fs, hash::{Hash, Hasher}, io::{BufRead, BufWriter, Write}, sync::atomic::{AtomicUsize, Ordering::Relaxed}};
use tok::*;
const MAXT: usize = 1000;
const PX: u32 = 48;

type Res = Result<(Vec<u16>, u64, u64, Value), &'static str>;
#[derive(Clone, PartialEq)]
struct Paint { fill: Vec<u16>, stroke: Vec<u16> }
struct El { paint: Paint, area: f32, x: f32, y: f32, t: Vec<u16>, free: bool }

fn opac(o: f32) -> Result<Option<u16>, &'static str> { let k = (o * 10.0).round() as i32; if k <= 0 { return Err("unsichtbar"); } Ok(if k >= 10 { None } else { Some(OP0 + k as u16 - 1) }) }
fn color(c: usvg::Color, pal: &Pal) -> u16 { if (c.red, c.green, c.blue) == (1, 2, 3) { CUR } else { pal.near([c.red, c.green, c.blue]) } }
fn paint(p: &usvg::Paint, op: f32, ts: tiny_skia::Transform, pal: &Pal, stroke: bool) -> Result<Vec<u16>, &'static str> {
    let base = |g: &usvg::BaseGradient| -> Result<(u16, u16, f32), &'static str> { let s = g.stops(); let (a, b) = (s.first().ok_or("grad")?, s.last().ok_or("grad")?);
        Ok((color(a.color(), pal), color(b.color(), pal), (a.opacity().get() + b.opacity().get()) / 2.0)) };
    let mk = |a: u16, b: u16, dir: u16, o: f32| -> Result<Vec<u16>, &'static str> { let o = opac(o * op)?; let mut v = if a == b || stroke { vec![FILL, a] } else { vec![GRAD, a, b, DIR0 + dir] }; v.extend(o); Ok(v) };
    match p {
        usvg::Paint::Color(c) => { let mut v = vec![FILL, color(*c, pal)]; v.extend(opac(op)?); Ok(v) }
        usvg::Paint::LinearGradient(g) => { let (a, b, o) = base(g)?; let t = ts.pre_concat(g.transform());
            let mut q = [tiny_skia::Point::from_xy(g.x1(), g.y1()), tiny_skia::Point::from_xy(g.x2(), g.y2())]; t.map_points(&mut q);
            let an = (q[1].y - q[0].y).atan2(q[1].x - q[0].x).to_degrees(); mk(a, b, ((an / 45.0).round() as i32).rem_euclid(8) as u16, o) }
        usvg::Paint::RadialGradient(g) => { let (a, b, o) = base(g)?; mk(a, b, 8, o) }
        usvg::Paint::Pattern(_) => Err("muster"),
    }
}
fn walk(g: &usvg::Group, op: f32, pal: &Pal, out: &mut Vec<El>) -> Result<(), &'static str> {
    if g.mask().is_some() { return Err("maske"); } if !g.filters().is_empty() { return Err("filter"); }
    // Zuschnitte (clip-path) werden nicht nachgebildet: wo sie sichtbar etwas abschneiden, faellt das beim Pixelvergleich in convert() auf.
    let op = op * g.opacity().get();
    for n in g.children() { match n {
        usvg::Node::Group(g) => walk(g, op, pal, out)?,
        usvg::Node::Path(p) => {
            if !p.is_visible() { continue; }
            let ts = p.abs_transform(); let sc = ((ts.sx * ts.sy - ts.kx * ts.ky).abs()).sqrt();
            let mut subs: Vec<Sub> = vec![]; let mut cur: Vec<Seg> = vec![]; let mut st = [0.0f32; 2]; let mut pos = st;
            let f = |p: tiny_skia::Point| { let mut q = [p]; ts.map_points(&mut q); [q[0].x, q[0].y] };
            let end = |cur: &mut Vec<Seg>, subs: &mut Vec<Sub>, z: bool| { if !cur.is_empty() { let s = std::mem::take(cur); let (a, b) = (s[0].a, s[s.len() - 1].b); let near = (a[0] - b[0]).abs() + (a[1] - b[1]).abs() < 0.6; subs.push(Sub { closed: z || (near && s.len() > 1), s }); } };
            for s in p.data().segments() { use tiny_skia::PathSegment::*; match s {
                MoveTo(q) => { end(&mut cur, &mut subs, false); st = f(q); pos = st; }
                LineTo(q) => { let q = f(q); cur.push(Seg { a: pos, c: None, b: q }); pos = q; }
                QuadTo(c, q) => { let (c, q) = (f(c), f(q)); let k = |a: P| [a[0] + (c[0] - a[0]) * 2.0 / 3.0, a[1] + (c[1] - a[1]) * 2.0 / 3.0]; cur.push(Seg { a: pos, c: Some([k(pos), k(q)]), b: q }); pos = q; }
                CubicTo(c, e, q) => { let (c, e, q) = (f(c), f(e), f(q)); cur.push(Seg { a: pos, c: Some([c, e]), b: q }); pos = q; }
                Close => { end(&mut cur, &mut subs, true); pos = st; }
            } } end(&mut cur, &mut subs, false);
            if subs.len() > 70 { return Err("zu viele Teile"); }
            let fill = match p.fill() { Some(x) => match paint(x.paint(), op * x.opacity().get(), ts, pal, false) { Ok(v) => Some((v, x.rule() == usvg::FillRule::EvenOdd)), Err("unsichtbar") => None, Err(e) => return Err(e) }, None => None };
            let stroke = match p.stroke() { Some(x) => { if x.dasharray().is_some() { return Err("gestrichelt"); }
                match paint(x.paint(), op * x.opacity().get(), ts, pal, true) { Ok(mut v) => { v[0] = if x.linecap() == usvg::LineCap::Round || x.linejoin() == usvg::LineJoin::Round { STROKE } else { STROKEB }; v.push(num((x.width().get() * sc).max(1.0))); Some(v) } Err("unsichtbar") => None, Err(e) => return Err(e) } } None => None };
            if fill.is_none() && stroke.is_none() { continue; }
            let has_f = fill.is_some(); let has_s = stroke.is_some();
            if has_f && !has_s { for s in subs.iter_mut() { s.closed = true; } }
            let w: Vec<(Sub, Info)> = subs.into_iter().map(|s| { let i = s.info(); (s, i) }).filter(|(_, i)| has_s || (i.area.abs() > 0.6)).collect();
            if w.iter().any(|(_, i)| i.bb[0] < -14.0 || i.bb[1] < -14.0 || i.bb[2] > 254.0 || i.bb[3] > 254.0) { return Err("ausserhalb"); }
            let (fv, eo) = fill.unwrap_or((vec![], false)); let pt = Paint { fill: fv, stroke: stroke.unwrap_or_default() };
            let groups: Vec<Vec<usize>> = if has_f { layers(&w, eo) } else { (0..w.len()).map(|i| vec![i]).collect() };
            let free = !(has_f && has_s) && !pt.fill.iter().chain(pt.stroke.iter()).take(5).any(|t| (OP0..DIR0).contains(t)) && pt.fill.first() != Some(&GRAD);
            for g in groups { let mut t = vec![]; for (k, i) in g.iter().enumerate() { if k > 0 { t.push(HOLE); } w[*i].0.emit(&w[*i].1, &mut t); } let i = &w[g[0]].1;
                out.push(El { paint: pt.clone(), area: (i.bb[2] - i.bb[0] + 1.0) * (i.bb[3] - i.bb[1] + 1.0), x: i.bb[0], y: i.bb[1], t, free }); }
        }
        _ => return Err("bild/text"),
    } } Ok(())
}
fn raster(t: &usvg::Tree) -> tiny_skia::Pixmap { let mut p = tiny_skia::Pixmap::new(PX, PX).unwrap(); let s = PX as f32 / 240.0; resvg::render(t, tiny_skia::Transform::from_scale(s, s), &mut p.as_mut()); p }
fn hash<T: Hash>(t: T) -> u64 { let mut h = DefaultHasher::new(); t.hash(&mut h); h.finish() }
fn keys(t: &[u16], p: &tiny_skia::Pixmap) -> (u64, u64) {
    let a = hash(t.iter().map(|v| if *v >= N0 { N0 + (v - N0) / 3 } else { *v }).collect::<Vec<_>>());
    let d = p.data(); let n = 16u32; let k = PX / n; let mut v = vec![];
    for y in 0..n { for x in 0..n { let mut s = [0u32; 4]; for j in 0..k { for i in 0..k { let o = (((y * k + j) * PX + x * k + i) * 4) as usize; for c in 0..4 { s[c] += d[o + c] as u32; } } } for c in s { v.push((c / (k * k) + 42) / 85); } } }
    (a, hash(v))
}
/// Sichtbare Fakten: Strichdicke (Erosionen), Farbanteile, Umriss.
fn fakten(p: &tiny_skia::Pixmap) -> Value {
    let n = PX as usize; let d = p.data(); let mut m: Vec<bool> = (0..n * n).map(|i| d[i * 4 + 3] > 127).collect();
    let ink = m.iter().filter(|x| **x).count(); let mut bb = [n, n, 0, 0]; let mut c = [0usize; 14];
    for i in 0..n * n { let a = d[i * 4 + 3] as u32; if a > 60 { let (x, y) = (i % n, i / n); bb = [bb[0].min(x), bb[1].min(y), bb[2].max(x + 1), bb[3].max(y + 1)]; } if a > 127 { let u = |k: usize| (d[i * 4 + k] as u32 * 255 / a).min(255) as u8; c[farbname([u(0), u(1), u(2)])] += 1; } }
    let mut e = 0; while m.iter().any(|x| *x) && e < 24 { let o = m.clone(); for y in 0..n { for x in 0..n { let i = y * n + x; m[i] = o[i] && x > 0 && y > 0 && x + 1 < n && y + 1 < n && o[i - 1] && o[i + 1] && o[i - n] && o[i + n]; } } e += 1; }
    let mut cs: Vec<(usize, usize)> = c.iter().enumerate().filter(|(_, v)| **v * 16 > ink).map(|(i, v)| (i, v * 100 / ink.max(1))).collect(); cs.sort_by(|a, b| b.1.cmp(&a.1));
    json!({"e": e, "ink": ink, "bb": bb, "c": cs})
}
fn convert(svg: &str, pal: &Pal, opt: &usvg::Options) -> Res {
    if svg.len() > 60000 { return Err("zu gross"); }
    if svg.contains("<animate") || svg.contains("<set") || svg.contains("<image") || svg.contains("<text") { return Err("animation/text"); }
    let tree = usvg::Tree::from_str(svg, opt).map_err(|_| "kaputt")?;
    let mut els = vec![]; walk(tree.root(), 1.0, pal, &mut els)?;
    if els.is_empty() { return Err("leer"); }
    // gleichfarbige Ebenen: grosse Formen zuerst
    let mut i = 0; while i < els.len() { let mut j = i + 1; while j < els.len() && els[j].free && els[i].free && els[j].paint == els[i].paint { j += 1; } els[i..j].sort_by(|a, b| b.area.total_cmp(&a.area).then(a.y.total_cmp(&b.y)).then(a.x.total_cmp(&b.x))); i = j; }
    let mut t: Vec<u16> = vec![]; let mut last: Option<&Paint> = None;
    for e in &els { if last != Some(&e.paint) { t.extend(&e.paint.fill); t.extend(&e.paint.stroke); last = Some(&e.paint); } t.extend(&e.t); }
    if t.len() > MAXT { return Err("zu lang"); }
    let t2 = usvg::Tree::from_str(&decode(&t, pal), opt).map_err(|_| "decoder")?;
    let (a, b) = (raster(&tree), raster(&t2)); let (mut da, mut ma, mut dc) = (0.0f32, 1.0f32, 0.0f32);
    for (x, y) in a.data().chunks(4).zip(b.data().chunks(4)) { da += (x[3] as f32 - y[3] as f32).abs(); ma += x[3].max(y[3]) as f32; dc += (0..3).map(|i| (x[i] as f32 - y[i] as f32).abs()).sum::<f32>() / 3.0; }
    if ma < 255.0 * 8.0 { return Err("fast leer"); }
    if da / ma > 0.10 { return Err("weicht ab: Form"); } if dc / ma > 0.10 { return Err("weicht ab: Farbe"); }
    let (ka, kb) = keys(&t, &b); let f = fakten(&b); Ok((t, ka, kb, f))
}
struct Out { b: BufWriter<fs::File>, j: BufWriter<fs::File>, n: usize, bad: std::collections::BTreeMap<&'static str, usize> }
impl Out {
    fn new(p: &str) -> Self { Out { b: BufWriter::new(fs::File::create(format!("{p}.bin")).unwrap()), j: BufWriter::new(fs::File::create(format!("{p}.jsonl")).unwrap()), n: 0, bad: Default::default() } }
    fn put(&mut self, mut m: Value, r: Res) { match r { Ok((t, a, b, f)) => { for v in &t { self.b.write_all(&v.to_le_bytes()).unwrap(); } m["n"] = json!(t.len()); m["k"] = f; m["a"] = json!(format!("{a:x}")); m["b"] = json!(format!("{b:x}")); writeln!(self.j, "{m}").unwrap(); self.n += 1; } Err(e) => *self.bad.entry(e).or_default() += 1 } }
    fn done(&self) { eprintln!("ok {} | verworfen {:?}", self.n, self.bad); }
}
fn wrap(body: &str, l: f64, t: f64, w: f64, h: f64) -> String { let k = 240.0 / w.max(h); let s = w.max(h);
    format!("<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" width=\"{}\" height=\"{}\" viewBox=\"{} {} {} {}\">{}</svg>", s * k, s * k, l - (s - w) / 2.0, t - (s - h) / 2.0, s, s, body.replace("currentColor", "#010203").replace("currentcolor", "#010203")) }

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect(); let pal = Pal::new(); let mut opt = usvg::Options::default(); opt.shape_rendering = usvg::ShapeRendering::GeometricPrecision;
    match a[0].as_str() {
        "palette" => println!("{}", json!(pal.rgb.iter().map(|c| format!("#{:02x}{:02x}{:02x}", c[0], c[1], c[2])).collect::<Vec<_>>())),
        "misch" => { let d = misch::Daten::laden(&a[2], a.get(6).map(|s| s == "val").unwrap_or(false)); let g = |i: usize, d: u64| a.get(i).and_then(|s| s.parse::<u64>().ok()).unwrap_or(d); misch::strom(&d, &a[1], g(3, 1), g(4, 128) as u32, g(5, 0) as usize, a.get(6).is_some()); }
        "zaehle" => { let d = misch::Daten::laden(&a[1], false);
            let mut h: Vec<u64> = (0..d.varianten).into_par_iter().filter_map(|v| { let b = d.variante(v, false); if b.t.len() > 900 { None } else { Some(hash(&b.t)) } }).collect();
            let gueltig = h.len(); h.par_sort_unstable(); h.dedup(); println!("Varianten {} | gueltig (<=900 Tokens) {} | verschieden {}", d.varianten, gueltig, h.len()); }
        "iconify" => { let mut o = Out::new(&a[1]); for f in &a[2..] {
            let v: Value = serde_json::from_slice(&fs::read(f).unwrap()).unwrap(); let set = v["prefix"].as_str().unwrap().to_string(); let g = |x: &Value, k: &str, d: f64| x[k].as_f64().or(v[k].as_f64()).unwrap_or(d);
            let ic: Vec<(&String, &Value)> = v["icons"].as_object().unwrap().iter().filter(|(_, x)| x["hidden"].as_bool() != Some(true)).collect();
            let r: Vec<(Value, Res)> = ic.par_iter().map(|(k, x)| (json!({"q": set, "id": k}), convert(&wrap(x["body"].as_str().unwrap(), g(x, "left", 0.0), g(x, "top", 0.0), g(x, "width", 16.0), g(x, "height", 16.0)), &pal, &opt))).collect();
            for (m, r) in r { o.put(m, r); } } o.done(); }
        "jsonl" => { let mut o = Out::new(&a[1]); let mut it = std::io::stdin().lock().lines(); loop {
            let c: Vec<String> = it.by_ref().take(8000).map(|l| l.unwrap()).collect(); if c.is_empty() { break; }
            let r: Vec<(Value, Res)> = c.par_iter().filter_map(|l| { let mut v: Value = serde_json::from_str(l).ok()?; let raw = v["svg"].as_str().or(v["svg_content"].as_str())?.to_string(); v.as_object_mut()?.retain(|k, _| !k.starts_with("svg")); v["q"] = json!(a[2]); 
                let s = (|| { if raw.len() > 60000 { return Err("zu gross"); } let t = usvg::Tree::from_str(&raw, &opt).map_err(|_| "kaputt")?; let z = t.size(); let s = z.width().max(z.height()); if z.width() == 240.0 && z.height() == 240.0 { return Ok(raw.clone()); }
                    // fremde Groessen: auf 240 einpassen
                    let open = raw.find("<svg").ok_or("kaputt")?; let k = 240.0 / s; let (w, h) = (z.width() * k, z.height() * k); let e = open + raw[open..].find('>').ok_or("kaputt")?; let head = &raw[open..e]; let vb = if head.contains("viewBox") { String::new() } else { format!(" viewBox=\"0 0 {} {}\"", z.width(), z.height()) };
                    let mut hd = String::new(); let mut rest = head; while let Some(p) = [" width=", " height=", " x=", " y=", " overflow="].iter().filter_map(|n| rest.find(n).map(|i| (i, n.len()))).min() { hd.push_str(&rest[..p.0]); let q = &rest[p.0 + p.1..]; let c = q.chars().next().unwrap_or('"'); let e = if c == '"' || c == '\'' { q[1..].find(c).map(|x| x + 2) } else { q.find(' ') }.unwrap_or(q.len()); rest = &q[e..]; } hd.push_str(rest);
                    let slash = hd.ends_with('/'); if slash { return Err("leer"); }
                    Ok(format!("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"240\" height=\"240\" viewBox=\"0 0 240 240\">{} overflow=\"visible\" x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\"{}{}</svg>", hd, (240.0 - w) / 2.0, (240.0 - h) / 2.0, w, h, vb, &raw[e..])) })();
                Some((v, s.and_then(|s| convert(&s, &pal, &opt)))) }).collect();
            for (m, r) in r { o.put(m, r); } } o.done(); }
        "skizzen" => { let mut o = Out::new(&a[1]); let per: usize = a[2].parse().unwrap(); for f in &a[3..] { let w = std::path::Path::new(f).file_stem().unwrap().to_str().unwrap().to_string(); for (m, r) in sketches(f, &w, per, &pal, &opt) { o.put(m, r); } } o.done(); }
        _ => panic!("unbekannt") }
}
/// Quick Draw: typische, saubere Zeichnungen auswaehlen und Striche als Bezierkurven anpassen.
fn sketches(f: &str, w: &str, per: usize, pal: &Pal, opt: &usvg::Options) -> Vec<(Value, Res)> {
    let txt = fs::read_to_string(f).unwrap(); let lines: Vec<&str> = txt.lines().collect();
    let all: Vec<(String, Vec<Vec<P>>, Vec<f32>)> = lines.par_iter().filter_map(|l| { let v: Value = serde_json::from_str(l).ok()?; if v["recognized"].as_bool() != Some(true) { return None; }
        let mut s: Vec<Vec<P>> = v["drawing"].as_array()?.iter().map(|s| { let (x, y) = (s[0].as_array().unwrap(), s[1].as_array().unwrap()); x.iter().zip(y).map(|(a, b)| [a.as_f64().unwrap() as f32, b.as_f64().unwrap() as f32]).collect() }).collect();
        if s.is_empty() || s.len() > 16 || s.iter().map(|s| s.len()).sum::<usize>() > 130 { return None; }
        let (mut x0, mut y0, mut x1, mut y1) = (1e9f32, 1e9f32, -1e9f32, -1e9f32); for p in s.iter().flatten() { x0 = x0.min(p[0]); y0 = y0.min(p[1]); x1 = x1.max(p[0]); y1 = y1.max(p[1]); }
        let m = (x1 - x0).max(y1 - y0); if m < 60.0 { return None; } let k = 204.0 / m; let (ox, oy) = (120.0 - (x0 + x1) / 2.0 * k, 120.0 - (y0 + y1) / 2.0 * k);
        for p in s.iter_mut().flatten() { *p = [p[0] * k + ox, p[1] * k + oy]; }
        let mut g = vec![0.0f32; 400]; for s in &s { for w in s.windows(2) { let n = (((w[1][0] - w[0][0]).powi(2) + (w[1][1] - w[0][1]).powi(2)).sqrt() / 4.0) as usize + 1; for i in 0..n { let t = i as f32 / n as f32; let (x, y) = ((w[0][0] + (w[1][0] - w[0][0]) * t) / 12.0, (w[0][1] + (w[1][1] - w[0][1]) * t) / 12.0); 
            for (dx, dy, q) in [(0.0, 0.0, 1.0f32), (1.0, 0.0, 0.5), (-1.0, 0.0, 0.5), (0.0, 1.0, 0.5), (0.0, -1.0, 0.5)] { let (a, b) = (x + dx, y + dy); if a >= 0.0 && b >= 0.0 && a < 20.0 && b < 20.0 { let c = &mut g[b as usize * 20 + a as usize]; *c = c.max(q); } } } } }
        let n = g.iter().map(|v| v * v).sum::<f32>().sqrt().max(1e-6); for v in g.iter_mut() { *v /= n; }
        Some((v["key_id"].as_str()?.to_string(), s, g)) }).collect();
    if all.is_empty() { return vec![]; }
    // k-Means ueber grobe Rasterbilder: nah am Zentrum = typische Zeichnung
    let k = 12.min(all.len()); let mut cen: Vec<Vec<f32>> = (0..k).map(|i| all[i * all.len() / k].2.clone()).collect(); let mut asg: Vec<(usize, f32)> = vec![];
    for _ in 0..8 { asg = all.par_iter().map(|x| (0..k).map(|c| (c, cen[c].iter().zip(&x.2).map(|(a, b)| a * b).sum::<f32>())).max_by(|a, b| a.1.total_cmp(&b.1)).unwrap()).collect();
        for c in 0..k { let mut m = vec![0.0f32; 400]; for (x, a) in all.iter().zip(&asg) { if a.0 == c { for i in 0..400 { m[i] += x.2[i]; } } } let n = m.iter().map(|v| v * v).sum::<f32>().sqrt(); if n > 1e-6 { for v in m.iter_mut() { *v /= n; } cen[c] = m; } } }
    let mut ord: Vec<usize> = (0..all.len()).collect(); ord.sort_by(|a, b| asg[*b].1.total_cmp(&asg[*a].1));
    let got = AtomicUsize::new(0); let mut out = vec![];
    for ch in ord.chunks(512) { if got.load(Relaxed) >= per { break; }
        let r: Vec<(Value, Res)> = ch.par_iter().map(|&i| { let (id, s, _) = &all[i]; let r = (|| { let mut t = vec![STROKE, CUR, num(10.0)];
            for q in s { let b = fit(q, 2.2, 58.0); let inf = b.info(); if inf.len < 5.0 && s.len() > 1 && s.len() > 8 { continue; } let c = b.clean(); if c.s.is_empty() { t.extend([M, num(q[0][0]), num(q[0][1]), L, num(q[0][0]), num(q[0][1])]); continue; }
                t.extend([M, num(c.s[0].a[0]), num(c.s[0].a[1])]); for g in &c.s { match g.c { None => t.extend([L, num(g.b[0]), num(g.b[1])]), Some([p, q]) => t.extend([C, num(p[0]), num(p[1]), num(q[0]), num(q[1]), num(g.b[0]), num(g.b[1])]) } } }
            if t.len() > 330 { return Err("zu lang"); } let tr = usvg::Tree::from_str(&decode(&t, pal), opt).map_err(|_| "decoder")?; let ra = raster(&tr); let (a, b) = keys(&t, &ra); Ok((t, a, b, fakten(&ra))) })();
            if r.is_ok() { got.fetch_add(1, Relaxed); } (json!({"q": "quickdraw", "id": id, "w": w, "s": (asg[i].1 * 1000.0) as i32}), r) }).collect(); out.extend(r); }
    let mut n = 0; out.retain(|(_, r)| { if r.is_ok() { n += 1; n <= per } else { true } }); out
}
