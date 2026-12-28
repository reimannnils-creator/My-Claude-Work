//! Mischer: erzeugt endlos Trainingsbeispiele mit exakt passendem Text.
//!   A = Text -> SVG (Tokens), B = Bild -> Beschreibung (Pixel + main_object/details)
use crate::tok::*; use rayon::prelude::*; use resvg::{tiny_skia, usvg}; use serde_json::Value; use std::{collections::HashMap, fs, io::Write};
mod varianten;

pub struct Rng(u64);
impl Rng { pub fn new(s: u64) -> Self { Rng(s.wrapping_mul(0x9E3779B97F4A7C15) ^ 0xD1B54A32D192ED03) }
    pub fn u(&mut self) -> u64 { self.0 = self.0.wrapping_add(0x9E3779B97F4A7C15); let mut z = self.0; z = (z ^ (z >> 30)).wrapping_mul(0xBF58476D1CE4E5B9); z = (z ^ (z >> 27)).wrapping_mul(0x94D049BB133111EB); z ^ (z >> 31) }
    pub fn f(&mut self) -> f32 { (self.u() >> 40) as f32 / (1u64 << 24) as f32 } pub fn r(&mut self, a: f32, b: f32) -> f32 { a + (b - a) * self.f() } pub fn n(&mut self, n: usize) -> usize { (self.u() % n.max(1) as u64) as usize } pub fn p(&mut self, p: f32) -> bool { self.f() < p }
    pub fn pick<'a, T>(&mut self, v: &'a [T]) -> &'a T { let i = self.n(v.len()); &v[i] } }

pub struct Item { o: usize, n: usize, st: u16, g: u8, m: String, z: String, zd: String, de: String, ge: char, r: String, a: Vec<String>, t: Vec<String>, td: Vec<String>, cols: Vec<(usize, u32)>, kl: usize, mono: bool, gut: bool, pruef: bool, w: f32, font: String, ch: String, bb: [f32; 4], web: bool }
/// Tokens bleiben in der Datei (Speicherabbild), so teilen sich beide Trainingsprozesse dieselben Seiten
pub struct Tokens(memmap2::Mmap);
impl std::ops::Deref for Tokens { type Target = [u16]; fn deref(&self) -> &[u16] { unsafe { std::slice::from_raw_parts(self.0.as_ptr() as *const u16, self.0.len() / 2) } } }
pub struct Daten { t: Tokens, it: Vec<Item>, val: Vec<usize>, cum: Vec<(f64, usize)>, kl: Vec<Vec<Vec<usize>>>, font: Vec<Vec<usize>>, name: HashMap<String, Vec<usize>>, branche: Vec<(String, String, Vec<String>)>, pal: Pal, fcol: Vec<Vec<u16>>, varlist: Vec<usize>, pub varianten: u64 }
const EN: [&str; 14] = ["black", "white", "gray", "red", "orange", "yellow", "green", "turquoise", "blue", "purple", "pink", "brown", "beige", "dark blue"];
const DE: [&str; 14] = ["schwarz", "weiß", "grau", "rot", "orange", "gelb", "grün", "türkis", "blau", "lila", "rosa", "braun", "beige", "dunkelblau"];

/// Wendet Skalierung/Verschiebung auf Tokens an; `rec` ersetzt currentColor.
fn place(t: &[u16], s: f32, dx: f32, dy: f32, rec: Option<u16>, fw: f32, out: &mut Vec<u16>) {
    let v = |k: u16| val(k) as f32; let x = |k: u16| num(v(k) * s + dx); let y = |k: u16| num(v(k) * s + dy); let l = |k: u16| num((v(k) * s).max(1.0)); let c = |k: u16| if k == CUR { rec.unwrap_or(CUR) } else { k };
    let mut i = 0; while i < t.len() { let k = t[i]; out.push(k); i += 1; match k {
        FILL => { out.push(c(t[i])); i += 1; if i < t.len() && (OP0..DIR0).contains(&t[i]) { out.push(t[i]); i += 1; } }
        GRAD => { out.extend([c(t[i]), c(t[i + 1]), t[i + 2]]); i += 3; if i < t.len() && (OP0..DIR0).contains(&t[i]) { out.push(t[i]); i += 1; } }
        STROKE | STROKEB => { out.push(c(t[i])); i += 1; if (OP0..DIR0).contains(&t[i]) { out.push(t[i]); i += 1; } out.push(num((v(t[i]) * s * fw).max(2.0))); i += 1; }
        CIRCLE => { out.extend([x(t[i]), y(t[i + 1]), l(t[i + 2])]); i += 3; }
        ELLIPSE => { out.extend([x(t[i]), y(t[i + 1]), l(t[i + 2]), l(t[i + 3])]); i += 4; }
        RECT => { let (a, b) = (x(t[i]), y(t[i + 1])); out.extend([a, b, num((v(t[i]) + v(t[i + 2])) * s + dx - val(a) as f32), num((v(t[i + 1]) + v(t[i + 3])) * s + dy - val(b) as f32), num(v(t[i + 4]) * s)]); i += 5; }
        M | L => { out.extend([x(t[i]), y(t[i + 1])]); i += 2; }
        C => { for j in 0..3 { out.extend([x(t[i + 2 * j]), y(t[i + 2 * j + 1])]); } i += 6; }
        _ => {} } }
}
fn bbox(t: &[u16]) -> [f32; 4] { let mut b = [1e9f32, 1e9, -1e9, -1e9]; let v = |k: u16| val(k) as f32; let mut w = 0.0; let mut i = 0;
    let mut a = |x: f32, y: f32, r: f32, q: f32| { b = [b[0].min(x - r), b[1].min(y - q), b[2].max(x + r), b[3].max(y + q)]; };
    while i < t.len() { let k = t[i]; i += 1; match k { FILL => { w = 0.0; i += 1; if i < t.len() && (OP0..DIR0).contains(&t[i]) { i += 1; } } GRAD => { w = 0.0; i += 3; } STROKE | STROKEB => { i += 1; if (OP0..DIR0).contains(&t[i]) { i += 1; } w = v(t[i]) / 2.0; i += 1; }
        CIRCLE => { a(v(t[i]), v(t[i + 1]), v(t[i + 2]) + w, v(t[i + 2]) + w); i += 3; } ELLIPSE => { a(v(t[i]), v(t[i + 1]), v(t[i + 2]) + w, v(t[i + 3]) + w); i += 4; }
        RECT => { let (x, y, p, q) = (v(t[i]), v(t[i + 1]), v(t[i + 2]), v(t[i + 3])); a(x + p / 2.0, y + q / 2.0, p / 2.0 + w, q / 2.0 + w); i += 5; }
        M | L => { a(v(t[i]), v(t[i + 1]), w, w); i += 2; }
        C => { for j in 0..3 { let q = if j == 2 { w } else { -1.0 }; if j == 2 { a(v(t[i + 4]), v(t[i + 5]), q, q); } else { let (px, py) = (v(t[i - 3 + 2 * 0]), 0.0); let _ = (px, py); } } // Kontrollpunkte zaehlen zu 3/4
            let (p0x, p0y) = (v(t[i - 3]), v(t[i - 2])); let (c1x, c1y, c2x, c2y, ex, ey) = (v(t[i]), v(t[i + 1]), v(t[i + 2]), v(t[i + 3]), v(t[i + 4]), v(t[i + 5])); for q in [0.25f32, 0.5, 0.75] { let u = 1.0 - q; let f = |a0: f32, a1: f32, a2: f32, a3: f32| u * u * u * a0 + 3.0 * u * u * q * a1 + 3.0 * u * q * q * a2 + q * q * q * a3; a(f(p0x, c1x, c2x, ex), f(p0y, c1y, c2y, ey), w, w); } i += 6; }
        _ => {} } } b }

impl Daten {
    pub fn laden(ord: &str, val: bool) -> Self {
        let t = Tokens(unsafe { memmap2::Mmap::map(&fs::File::open(format!("{ord}/alle.bin")).unwrap()).unwrap() });
        let s = |v: &Value| v.as_str().unwrap_or("").to_string(); let l = |v: &Value| v.as_array().map(|a| a.iter().map(|x| x.as_str().unwrap_or("").to_string()).collect::<Vec<_>>()).unwrap_or_default();
        // zeilenweise in Bloecken einlesen, damit die Textdatei nie ganz im Speicher liegt
        let mut zeilen = std::io::BufRead::lines(std::io::BufReader::with_capacity(1 << 22, fs::File::open(format!("{ord}/alle.jsonl")).unwrap())); let mut it: Vec<Item> = vec![];
        loop { let block: Vec<String> = zeilen.by_ref().take(100_000).map(|z| z.unwrap()).collect(); if block.is_empty() { break; }
        it.par_extend(block.par_iter().filter_map(|z| { let v: Value = serde_json::from_str(z).unwrap(); let pruef = v["v"].as_bool() == Some(true) || v["v"].as_i64() == Some(1); if pruef && !val { return None; } let (o, n) = (v["o"].as_u64().unwrap() as usize, v["n"].as_u64().unwrap() as usize);
            Some(Item { o, n, st: v["st"].as_u64().unwrap() as u16, g: v["g"].as_u64().unwrap() as u8, m: s(&v["m"]), z: s(&v["z"]), zd: s(&v["zd"]), de: s(&v["de"]), ge: s(&v["ge"]).chars().next().unwrap_or('?'), r: s(&v["r"]), a: l(&v["a"]), t: l(&v["t"]), td: l(&v["td"]), cols: v["k"]["c"].as_array().unwrap().iter().map(|x| (x[0].as_u64().unwrap() as usize, x[1].as_u64().unwrap() as u32)).collect(), kl: v["kl"].as_u64().unwrap_or(0) as usize, mono: v["mono"].as_bool().unwrap(), gut: v["gut"].as_bool().unwrap(), pruef, w: v["w"].as_f64().unwrap() as f32, font: s(&v["f"]), ch: s(&v["c"]), bb: bbox(&t[o..o + n]), web: matches!(v["q"].as_str(), Some("svgfind" | "svgrepo")) }) })); }
        // Mischgewichte je Gruppe: Icons 86 %, Skizzen 2 %, Buchstaben 6 %, Clipart 6 %
        let anteil = [0.86, 0.02, 0.06, 0.06]; let mut su = [0.0f64; 4]; let we = |i: &Item| i.w as f64 * if i.g == 0 && !i.gut { 0.5 } else { 1.0 }; for i in it.iter().filter(|i| i.pruef == val) { su[i.g as usize] += we(i); }
        let mut c = 0.0; let cum = it.iter().enumerate().filter(|(_, i)| i.pruef == val).map(|(k, i)| { c += we(i) / su[i.g as usize] * anteil[i.g as usize]; (c, k) }).collect();
        let nk = fs::read_to_string(format!("{ord}/klassen.txt")).unwrap().lines().filter(|l| !l.starts_with('#')).count(); let mut kl: Vec<Vec<Vec<usize>>> = vec![]; let mut ix: Vec<HashMap<String, usize>> = vec![HashMap::new(); nk + 1]; kl.resize(nk + 1, vec![]);
        let mut name: HashMap<String, Vec<usize>> = HashMap::new(); let mut fm: HashMap<String, Vec<usize>> = HashMap::new();
        for (k, i) in it.iter().enumerate() { if i.pruef { continue; } if i.g == 2 { fm.entry(i.font.clone()).or_default().push(k); continue; }
            if i.web { continue; } // Netz-Titel sind oft ungenau: fuer Szenenmotive und Logo-Zeichen nur gepflegte Quellen
            if i.kl > 0 && i.n < 330 && i.z.is_empty() && i.g != 1 { let e = *ix[i.kl].entry(i.m.clone()).or_insert_with(|| { kl[i.kl].push(vec![]); kl[i.kl].len() - 1 }); kl[i.kl][e].push(k); }
            if i.z.is_empty() && i.n < 260 && i.g != 1 { name.entry(i.m.clone()).or_default().push(k); } }
        let branche = fs::read_to_string(format!("{ord}/branchen.txt")).unwrap().lines().filter(|l| !l.starts_with('#')).map(|l| { let (a, b) = l.split_once(':').unwrap(); let (e, d) = a.split_once('|').unwrap(); (e.to_string(), d.to_string(), b.split_whitespace().map(|w| w.replace('_', " ")).filter(|w| name.contains_key(w)).collect::<Vec<_>>()) }).filter(|b| !b.2.is_empty()).collect();
        let pal = Pal::new(); let mut fcol = vec![vec![]; 14]; for (i, c) in pal.rgb.iter().enumerate() { let o = oklab(*c); let ch = (o[1] * o[1] + o[2] * o[2]).sqrt(); let f = farbname(*c); if f <= 2 || ch > 0.09 || f == 11 || f == 12 || f == 13 { fcol[f].push(PAL0 + i as u16); } }
        let mut font: Vec<Vec<usize>> = fm.into_values().filter(|v| v.len() > 20).collect(); font.sort();
        eprintln!("{} Vorlagen, {} Schriften, {} Motive, Szenenmotive {:?}", it.len(), font.len(), name.len(), kl.iter().map(|k| k.len()).collect::<Vec<_>>());
        // Vorlagen fuer farbige Varianten: einfarbige, nicht zu lange Icons; klare (bekanntes Motiv) doppelt
        let mut varlist = vec![]; for (k, i) in it.iter().enumerate() { if i.pruef == val && i.g == 0 && i.mono && i.n <= 450 && (i.bb[2] - i.bb[0]).max(i.bb[3] - i.bb[1]) > 60.0 { varlist.push(k); if i.gut { varlist.push(k); } } }
        let varianten = fs::read_to_string(format!("{ord}/varianten.txt")).ok().and_then(|s| s.trim().parse().ok()).unwrap_or(0u64);
        let val = it.iter().enumerate().filter(|(_, i)| i.pruef).map(|(k, _)| k).collect(); Daten { t, it, val, cum, kl, font, name, branche, pal, fcol, varlist, varianten }
    }
    fn tok(&self, i: usize) -> &[u16] { let x = &self.it[i]; &self.t[x.o..x.o + x.n] }
    fn zieh(&self, r: &mut Rng) -> usize { let v = r.f() as f64 * self.cum.last().unwrap().0; self.cum[self.cum.partition_point(|c| c.0 < v).min(self.cum.len() - 1)].1 }
    /// zufaellige bunte Farbe: (Farbnummer, Palettentoken)
    fn bunt(&self, r: &mut Rng) -> (usize, u16) { let f = *r.pick(&[3usize, 3, 4, 5, 6, 6, 7, 8, 8, 9, 10, 11, 13, 0]); (f, *r.pick(&self.fcol[f])) }
    fn hell(&self, t: u16) -> f32 { if t == CUR { 0.0 } else { oklab(self.pal.rgb[(t - PAL0) as usize])[0] } }
}
pub struct Bsp { pub st: u16, pub prompt: String, pub main: String, pub det: String, pub main_de: String, pub det_de: String, pub t: Vec<u16>, pub bg: u16, pub art: u8 }

// ---------- Sprache ----------
fn an(s: &str) -> String { if s.is_empty() { return String::new(); } let f = s.chars().next().unwrap(); if viele(s) { s.to_string() } else if ("aeio".contains(f) && !s.starts_with("euro") && !s.starts_with("one")) || (f == 'u' && !["uni", "use", "usb", "ufo", "ukr", "u-", "ur", "ut"].iter().any(|p| s.starts_with(p))) || s.starts_with("hour") { format!("an {s}") } else { format!("a {s}") } }
fn viele(s: &str) -> bool { let l = s.rsplit(' ').next().unwrap_or(s); (l.ends_with('s') && !l.ends_with("ss") && !l.ends_with("us") && !l.ends_with("is") && !["lens", "canvas", "atlas", "christmas", "gas", "compass", "dress"].contains(&l)) || ["people", "hair", "money", "bread", "rice", "corn", "milk", "water", "fire", "grass", "music", "luggage", "wood", "snow", "rain", "food", "popcorn", "text", "security", "traffic", "wifi", "bluetooth", "undo", "redo", "health", "jewelry", "furniture", "equipment", "clothing", "software", "hardware"].contains(&l) }
fn adj(d: &str, ge: char, dat: bool) -> String { if d.ends_with('a') || d == "beige" { return d.into(); } if d == "orange" { return format!("orange{}", if dat || ge == 'p' { "n" } else { match ge { 'm' => "r", 'n' => "s", _ => "" } }).replace("orangen", "orangefarbenen").replace("oranger", "orangefarbener").replace("oranges", "orangefarbenes"); } let b = d; format!("{b}{}", if dat { "en" } else { match ge { 'm' => "er", 'n' => "es", _ => "e" } }) }
/// "ein kleiner Esel" / Dativ "einem kleinen Haus"
fn ein(a: &[&str], n: &str, ge: char, dat: bool) -> String { let g = if ge == '?' { 'n' } else { ge }; let art = match (g, dat) { ('p', _) => "", ('f', true) => "einer ", ('f', false) => "eine ", (_, true) => "einem ", _ => "ein " }; let mut s = String::from(art); for x in a { if !x.is_empty() { s += &adj(x, g, dat); s.push(' '); } }
    let mut n = n.to_string(); if dat && g == 'm' && ((n.ends_with('e') && n != "Käse") || ["Bär", "Elefant", "Leopard", "Astronaut", "Pirat", "Polizist", "Soldat", "Prinz", "Planet", "Komet", "Teddybär"].contains(&n.as_str())) { n += if n.ends_with('e') { "n" } else { "en" }; } if dat && g == 'p' && !n.ends_with('n') && !n.ends_with('s') { n.push('n'); } s + &n }
fn liste(v: &[String], und: &str) -> String { match v.len() { 0 => String::new(), 1 => v[0].clone(), n => format!("{} {} {}", v[..n - 1].join(", "), und, v[n - 1]) } }
const PLURAL: [(&str, &str, &str); 22] = [("daisy", "daisies", "Gänseblümchen"), ("sprout", "sprouts", "Keimlinge"), ("seedling", "seedlings", "Keimlinge"), ("pumpkin", "pumpkins", "Kürbisse"), ("blossom", "blossoms", "Blüten"), ("cherry blossom", "cherry blossoms", "Kirschblüten"), ("hibiscus", "hibiscus flowers", "Hibiskusblüten"), ("leaf", "leaves", "Blätter"), ("flower", "flowers", "Blumen"), ("tulip", "tulips", "Tulpen"), ("rose", "roses", "Rosen"), ("sunflower", "sunflowers", "Sonnenblumen"), ("mushroom", "mushrooms", "Pilze"), ("bush", "bushes", "Büsche"), ("rock", "rocks", "Felsen"), ("cactus", "cacti", "Kakteen"), ("tree", "trees", "Bäume"), ("evergreen tree", "evergreen trees", "Nadelbäume"), ("palm tree", "palm trees", "Palmen"), ("star", "stars", "Sterne"), ("cloud", "clouds", "Wolken"), ("bird", "birds", "Vögel")];

fn rect(c: u16, x: f32, y: f32, w: f32, h: f32, r: f32, t: &mut Vec<u16>) { t.extend([FILL, c, RECT, num(x), num(y), num(w), num(h), num(r)]); }
impl Daten {
    /// ein Einzelstueck, evtl. umgefaerbt
    fn einzel(&self, r: &mut Rng, i: usize, bild: bool) -> Bsp {
        let x = &self.it[i]; let mut t = vec![]; let mut col = None; let mut st = x.st;
        if x.mono && r.p(if bild { 0.45 } else { 0.4 }) { col = Some(self.bunt(r)); }
        let s = if bild { r.r(0.55, 1.02) } else if r.p(0.35) { r.r(0.8, 1.0) } else { 1.0 }; let f = 1.0 - s; let (dx, dy) = if bild { (r.r(0.0, 240.0 * f), r.r(0.0, 240.0 * f)) } else { (120.0 * f, 120.0 * f) };
        place(self.tok(i), s, dx, dy, col.map(|c| c.1), if x.g == 1 { r.r(0.7, 1.5) } else { 1.0 }, &mut t);
        // Farbworte
        let mut cs: Vec<usize> = match col { Some(c) => vec![c.0], None => x.cols.iter().filter(|c| c.1 >= 14).take(3).map(|c| c.0).collect() }; if cs.is_empty() { cs.push(x.cols.first().map(|c| c.0).unwrap_or(0)); }
        let nur_schwarz = cs == [0]; let ce = |f: &dyn Fn(usize) -> String, u: &str| liste(&cs.iter().map(|c| f(*c)).collect::<Vec<_>>(), u);
        let hat_de = !x.de.is_empty() && x.ge != '?'; let mz = if x.z.is_empty() { String::new() } else { format!(" {}", x.z) }; let mzd = if x.zd.is_empty() { String::new() } else { format!(" {}", x.zd) };
        // ---- Beschreibung
        let col_e = if cs.len() == 1 { EN[cs[0]].to_string() } else { ce(&|c| EN[c].to_string(), "and") }; let bold = x.t.iter().any(|t| t == "bold");
        let stil = match st { 4 => "outline icon", 5 => "solid icon", 6 => "two-tone icon", 7 => "flat colorful illustration", 8 => "hand-drawn sketch", 11 => "clip art drawing", _ => "" }; let stil_d = match st { 4 => ("Linien-Icon", 'n'), 5 => ("Flächen-Icon", 'n'), 6 => ("Zweiton-Icon", 'n'), 7 => ("flache bunte Illustration", 'f'), 8 => ("handgezeichnete Skizze", 'f'), 11 => ("Clipart-Zeichnung", 'f'), _ => ("", 'n') };
        let (det, det_de) = if x.g == 2 { let art = x.t.iter().find(|t| ["serif", "sans serif", "handwriting", "display", "monospace"].contains(&t.as_str())).cloned().unwrap_or_default();
                (format!("the {}{} in {}{}{} type", if x.t.iter().any(|t| t == "lowercase") { "lowercase " } else { "" }, x.m, if bold { "bold " } else { "" }, EN[cs[0]], if art.is_empty() { String::new() } else { format!(" {art}") }), format!("{} {}{} in {}{} Schrift", if x.ge == 'f' { "die" } else { "der" }, if x.t.iter().any(|t| t == "lowercase") { "kleine " } else { "" }, x.de, if bold { "fetter " } else { "" }, adj(DE[cs[0]], 'm', false))) }
            else if st == 7 || st == 11 { (format!("a {stil} of {}{mz}, mainly {}", an(&x.m), ce(&|c| EN[c].to_string(), "and")), format!("eine {}{}{mzd}, hauptsächlich {}", stil_d.0, if hat_de { format!(" von {}", ein(&[], &x.de, x.ge, true)) } else { format!(", Motiv: {}", if x.de.is_empty() { &x.m } else { &x.de }) }, ce(&|c| DE[c].to_string(), "und"))) }
            else { (if x.gut { format!("a simple {col_e} {stil} of {}{mz}", an(&x.m)) } else { format!("a simple {col_e} {stil} for {}{mz}", x.m) }, format!("{}{}{mzd}", ein(&["einfach", DE[cs[0]]], stil_d.0, stil_d.1, false), if hat_de { format!(" von {}", ein(&[], &x.de, x.ge, true)) } else { format!(", Motiv: {}", if x.de.is_empty() { &x.m } else { &x.de }) })) };
        // ---- Prompt
        let mut p = String::new(); if !bild { let de = !x.de.is_empty() && r.p(0.42); let genau = r.f();
            let mit_farbe = (col.is_some() && r.p(0.88)) || (col.is_none() && !nur_schwarz && r.p(0.22));
            if de { let base = format!("{}{}", x.de, mzd); p = if mit_farbe && hat_de && r.p(0.6) { let a = DE[cs[0]]; format!("{}{}", ein(&[a], &x.de, x.ge, false).trim_start_matches(if r.p(0.5) { "ein " } else { "~" }).trim_start_matches(if r.p(0.5) { "eine " } else { "~" }), mzd) } else if mit_farbe { format!("{base}, {}", ce(&|c| DE[c].to_string(), "und")) } else if hat_de && r.p(0.2) { format!("{}{}", ein(&[], &x.de, x.ge, false), mzd) } else { base }; }
            else { let base = if genau < 0.5 || x.r.is_empty() { format!("{}{mz}", x.m) } else if genau < 0.85 || x.a.is_empty() { x.r.clone() } else { r.pick(&x.a).clone() }; p = if mit_farbe { if cs.len() == 1 && r.p(0.75) { format!("{} {base}", EN[cs[0]]) } else { format!("{base}, {}", ce(&|c| EN[c].to_string(), "and")) } } else { base }; if r.p(0.12) { p = an(&p); } }
            let tg = if de { &x.td } else { &x.t }; if !tg.is_empty() && r.p(0.22) { for _ in 0..1 + r.n(3) { let w = r.pick(tg).clone(); if !p.contains(&w) { p += ", "; p += &w; } } }
            if r.p(0.14) && x.g != 2 { p += if de { match st { 4 => " linien-icon", 5 => " gefüllt", 6 => " zweiton", 7 => " bunt", 8 => " skizze", _ => " clipart" } } else { match st { 4 => " outline icon", 5 => " solid", 6 => " duotone", 7 => " colorful", 8 => " sketch", _ => " clipart" } }; }
            if r.p(0.1) { st = 0; } }
        Bsp { st, prompt: p, main: format!("{}{}", x.m, ""), det, main_de: if x.de.is_empty() { x.m.clone() } else { x.de.clone() }, det_de, bg: self.grund(r, &t), t, art: if x.gut { 0 } else { 1 } }
    }
    /// passender Hintergrund fuers Bild (nur Modell B)
    fn grund(&self, r: &mut Rng, t: &[u16]) -> u16 { let mut dunkel = 0; let mut hell = 0; for w in t.windows(2) { if [FILL, GRAD, STROKE, STROKEB].contains(&w[0]) && (CUR..N0).contains(&w[1]) { if self.hell(w[1]) > 0.8 { hell += 1 } else { dunkel += 1 } } }
        if hell > 2 * dunkel { *r.pick(&[PAL0 + 1, PAL0 + 2, PAL0 + 3, PAL0 + 7]) } else if r.p(0.75) || dunkel == 0 { PAL0 + 15 } else { *r.pick(&[PAL0 + 14, PAL0 + 13]) } }
    /// Motiv aus einer Klasse: erst Motiv, dann Zeichnung waehlen; bunt bevorzugt
    fn motiv(&self, r: &mut Rng, k: usize) -> usize { let m = r.pick(&self.kl[k]); let mut i = *r.pick(m); for _ in 0..4 { if self.it[i].st == 7 { break; } i = *r.pick(m); } i }
    /// setzt Objekt i so, dass sein Umriss Hoehe h hat und bei (cx, unten) steht. -> Farbnummer falls gefaerbt
    fn stell(&self, i: usize, h: f32, cx: f32, unten: f32, rec: Option<(usize, u16)>, t: &mut Vec<u16>) -> usize {
        let x = &self.it[i]; let b = x.bb; let s = (h / (b[3] - b[1]).max(20.0)).min(h * 1.5 / (b[2] - b[0]).max(20.0)); place(self.tok(i), s, cx - (b[0] + b[2]) / 2.0 * s, unten - b[3] * s, rec.map(|c| c.1), 1.0, t); if x.mono { rec.map(|c| c.0).unwrap_or(0) } else { x.cols.first().map(|c| c.0).unwrap_or(0) } }
    fn szene(&self, r: &mut Rng) -> Bsp {
        let mut t = vec![]; let kh = *r.pick(&[1usize, 1, 1, 1, 2, 2, 3, 4, 5, 5, 8, 8, 10]); let main = self.motiv(r, kh); let wasser = kh == 8; let innen = kh == 10;
        // Himmel
        let sk = r.n(10); let (sky_e, sky_d) = if innen { rect(*r.pick(&[PAL0 + 14, PAL0 + 13, self.fcol[12][0], self.fcol[12][self.fcol[12].len() / 2]]), 0.0, 0.0, 240.0, 240.0, 0.0, &mut t); ("", "") } else { match sk {
            0..=3 => { rect(self.pal.near([176, 222, 250]), 0.0, 0.0, 240.0, 240.0, 0.0, &mut t); ("under a light blue sky", "unter hellblauem Himmel") }
            4 => { rect(self.pal.near([20, 30, 80]), 0.0, 0.0, 240.0, 240.0, 0.0, &mut t); ("at night", "bei Nacht") }
            5 => { t.extend([GRAD, self.pal.near([255, 150, 90]), self.pal.near([255, 215, 140]), DIR0 + 2, RECT, num(0.0), num(0.0), num(240.0), num(240.0), num(0.0)]); ("at sunset", "bei Sonnenuntergang") }
            _ => ("", "") } };
        // Boden
        let y0 = r.r(135.0, 178.0); let gr = [[110u8, 190, 80], [80, 165, 70], [140, 205, 95]]; let g = *r.pick(&gr);
        let huegel = |r: &mut Rng, c: u16, y: f32, a: f32, t: &mut Vec<u16>| { let (y1, y2) = (y + r.r(-a, a), y + r.r(-a, a)); t.extend([FILL, c, M, num(0.0), num(y1), C, num(r.r(50.0, 90.0)), num(y - r.r(0.0, 1.6 * a)), num(r.r(140.0, 190.0)), num(y + r.r(-a, a)), num(240.0), num(y2), L, num(240.0), num(240.0), L, num(0.0), num(240.0), Z]); };
        let (bo_e, bo_d) = if wasser { let c = self.pal.near(*r.pick(&[[40, 120, 220], [30, 150, 200], [70, 160, 230]])); huegel(r, c, y0, 5.0, &mut t); ("on the blue sea", "auf dem blauen Meer") } else if innen { let c = self.pal.near(*r.pick(&[[150, 100, 60], [190, 140, 90], [120, 80, 50]])); rect(c, 0.0, y0, 240.0, 240.0 - y0, 0.0, &mut t); ("on a brown table", "auf einem braunen Tisch") } else { match r.n(12) {
            0..=4 => { huegel(r, self.pal.near(g), y0, 6.0, &mut t); let v = r.n(3); if v == 0 { ("on a big green field", "auf einem großen grünen Feld") } else if v == 1 { ("on a green meadow", "auf einer grünen Wiese") } else { ("on green grass", "auf grünem Gras") } }
            5..=6 => { huegel(r, self.pal.near([150, 205, 120]), y0 - 14.0, 22.0, &mut t); huegel(r, self.pal.near(g), y0 + 4.0, 12.0, &mut t); ("in front of green hills", "vor grünen Hügeln") }
            7 => { huegel(r, self.pal.near([235, 200, 130]), y0, 10.0, &mut t); ("in the desert", "in der Wüste") }
            8 => { huegel(r, self.pal.near([238, 242, 250]), y0, 9.0, &mut t); if t.len() < 40 && sky_e.is_empty() { let mut q = vec![]; rect(self.pal.near([176, 222, 250]), 0.0, 0.0, 240.0, 240.0, 0.0, &mut q); q.extend(t.iter()); t = q; } ("in the snow", "im Schnee") }
            9 => { rect(self.pal.near([60, 140, 225]), 0.0, y0 - 22.0, 240.0, 40.0, 0.0, &mut t); huegel(r, self.pal.near([240, 215, 150]), y0 + 6.0, 6.0, &mut t); ("on a sandy beach by the sea", "am Sandstrand vor dem Meer") }
            10 => { rect(self.pal.near([110, 110, 115]), 0.0, y0, 240.0, 240.0 - y0, 0.0, &mut t); ("on a gray road", "auf einer grauen Straße") }
            _ => { t.extend([STROKE, CUR, num(6.0), M, num(14.0), num(y0 + 30.0), L, num(226.0), num(y0 + 30.0)]); ("on a line", "auf einer Linie") } } };
        let linie = bo_e == "on a line"; let gras = bo_e.contains("green"); let mut mit_e: Vec<String> = vec![]; let mut mit_d: Vec<String> = vec![]; let mut kurz: Vec<String> = vec![]; let mut kurz_d: Vec<String> = vec![];
        let gen = |i: usize| -> (String, String, char) { let x = &self.it[i]; (x.m.clone(), if x.de.is_empty() { x.m.clone() } else { x.de.clone() }, x.ge) };
        // Himmelsobjekt
        if !innen && r.p(0.55) { let i = if r.p(0.7) { self.motiv(r, 6) } else { self.motiv(r, 7) }; let (m, d, ge) = gen(i); let ort = r.n(3); let cx = [48.0, 120.0, 192.0][ort] + r.r(-8.0, 8.0); if t.len() + self.it[i].n < 520 { let f = match m.as_str() { "sun" | "star" | "moon" | "crescent moon" => 5, "cloud" => if sky_e.contains("blue") { 1 } else { 2 }, _ => self.bunt(r).0 }; let c = (f, *r.pick(&self.fcol[f])); let h = r.r(34.0, 54.0); let c = self.stell(i, h, cx, h + r.r(8.0, 24.0), Some(c), &mut t);
            let (oe, od) = [("at the top left", "oben links"), ("at the top", "oben"), ("at the top right", "oben rechts")][ort]; mit_e.push(format!("{} {oe}", an(&format!("{} {m}", EN[c])))); mit_d.push(format!("{} {od}", ein(&[DE[c]], &d, ge, true))); kurz.push(m); kurz_d.push(d); } }
        // Hintergrund
        if !innen && !linie && r.p(0.6) { let k = if wasser { *r.pick(&[3usize, 8]) } else { *r.pick(&[3usize, 3, 4, 4]) }; let i = self.motiv(r, k); if self.it[i].m != self.it[main].m && t.len() + self.it[i].n < 560 { let (m, d, ge) = gen(i); let c = self.bunt(r); let links = r.p(0.5); let h = r.r(38.0, 62.0); let c = self.stell(i, h, if links { r.r(35.0, 80.0) } else { r.r(160.0, 205.0) }, y0 + r.r(2.0, 9.0), Some(c), &mut t); let far = r.p(0.4);
            mit_e.push(if far { format!("{} in the background", an(&format!("small {} {m}", EN[c]))) } else { format!("{} in the background", an(&format!("small {m}"))) }); mit_d.push(format!("{} im Hintergrund", if far { ein(&["klein", DE[c]], &d, ge, true) } else { ein(&["klein"], &d, ge, true) })); kurz.push(m); kurz_d.push(d); } }
        // Hauptobjekt
        let g = r.n(3); let h = [r.r(56.0, 80.0), r.r(92.0, 124.0), r.r(140.0, 172.0)][g]; let (ge_, gd) = [("small ", "klein"), ("", ""), ("big ", "groß")][g]; let px = r.n(4); let cx = [120.0, 120.0, 72.0, 168.0][px]; let un = if linie { y0 + 27.0 } else if wasser { y0 + h * 0.3 } else { (y0 + r.r(16.0, 44.0)).max(h + 8.0).min(226.0) };
        let (m, d, ge) = gen(main); let c = self.bunt(r); let c = self.stell(main, h, cx, un, Some(c), &mut t); let fc = r.p(0.5); let (fe, fd) = if fc { (format!("{} ", EN[c]), DE[c]) } else { (String::new(), "") }; let (oe, od) = [("", ""), ("", ""), (" on the left", " links"), (" on the right", " rechts")][px];
        // Vordergrund: Blumen, Pilze ... als Reihe
        if (gras || linie) && r.p(0.6) { let i = self.motiv(r, 9); if self.it[i].n < 90 && self.it[i].m != m { let n = 2 + r.n(4); let c1 = self.bunt(r); let c2 = if r.p(0.5) { self.bunt(r) } else { c1 }; let hh = r.r(24.0, 36.0); let y = if linie { un } else { (un + r.r(8.0, 18.0)).min(236.0) }; let mut ok = false; for j in 0..n { if t.len() + self.it[i].n < 860 { let xx = (j as f32 + 0.5) * 240.0 / n as f32 + r.r(-9.0, 9.0); self.stell(i, hh, xx, y + r.r(-4.0, 2.0), Some(if j % 2 == 0 { c1 } else { c2 }), &mut t); ok = true; } }
            if ok { let (pe, pd, mm) = PLURAL.iter().find(|p| p.0 == self.it[i].m).map(|p| (p.1.to_string(), p.2.to_string(), true)).unwrap_or((format!("{}s", self.it[i].m), String::new(), false)); let mono = self.it[i].mono; let ce = if !mono { String::new() } else if c1.0 == c2.0 { format!("{} ", EN[c1.0]) } else { format!("{} and {} ", EN[c1.0], EN[c2.0]) }; let cd = if !mono { vec![] } else if c1.0 == c2.0 { vec![adj(DE[c1.0], 'p', true)] } else { vec![adj(DE[c1.0], 'p', true), adj(DE[c2.0], 'p', true)] };
                mit_e.push(format!("{ce}{pe} at the front")); mit_d.push(format!("{}{} vorne", if cd.is_empty() { String::new() } else { format!("{} ", cd.join(" und ")) }, if mm { ein(&[], &pd, 'p', true) } else { self.it[i].de.clone() })); kurz.push(pe); kurz_d.push(if mm { pd } else { self.it[i].de.clone() }); } } }
        let sk_e = if sky_e.is_empty() { String::new() } else { format!(" {sky_e}") }; let sk_d = if sky_d.is_empty() { String::new() } else { format!(" {sky_d}") };
        let det = format!("{} {}{}{}", an(&format!("{ge_}{fe}{m}")), bo_e, sk_e, format!("{oe}{}", if mit_e.is_empty() { String::new() } else { format!(" with {}", liste(&mit_e, "and")) })).replace("  ", " ");
        let det_de = format!("{}{od} {}{}{}", ein(&[gd, fd], &d, ge, false), bo_d, sk_d, if mit_d.is_empty() { String::new() } else { format!(" mit {}", liste(&mit_d, "und")) });
        let p = match r.n(6) { 0 | 1 => det.clone(), 2 | 3 => det_de.clone(), 4 => format!("{m} {bo_e}{}", if kurz.is_empty() { String::new() } else { format!(", {}", kurz.join(", ")) }), _ => format!("{d} {bo_d}{}", if kurz_d.is_empty() { String::new() } else { format!(", {}", kurz_d.join(", ")) }) };
        Bsp { st: if r.p(0.15) { 0 } else { 7 }, prompt: p, main: m, det, main_de: d, det_de, t, bg: PAL0 + 15, art: 2 }
    }
    /// Schriftzug aus Grossbuchstaben einer Schrift; Rueckgabe Breite
    fn wort(&self, f: &[usize], w: &str, h: f32, cx: f32, unten: f32, maxw: f32, col: u16, t: &mut Vec<u16>) -> bool {
        let mut g = vec![]; for c in w.chars() { let s = c.to_string(); match f.iter().find(|i| self.it[**i].ch == s) { Some(i) => g.push(*i), None => return false } }
        let mut ws = vec![]; for i in &g { let b = self.it[*i].bb; let s = h / (b[3] - b[1]).max(20.0); let mut s = s; if self.it[*i].ch == "I" { s = s.min(1.2); } ws.push((s, (b[2] - b[0]) * s)); } let gap = h * 0.13; let tot: f32 = ws.iter().map(|w| w.1).sum::<f32>() + gap * (g.len() - 1) as f32; let k = (maxw / tot).min(1.0);
        let mut x = cx - tot * k / 2.0; let base = unten - (h - h * k) / 2.0; let mut n = 0; for i in &g { n += self.it[*i].n; } if n > 420 { return false; }
        for (i, (s, b)) in g.iter().zip(&ws) { let bb = self.it[*i].bb; let q = s * k; place(self.tok(*i), q, x - bb[0] * q, base - bb[3] * q, Some(col), 1.0, t); x += (b + gap) * k; } true }
    fn logo(&self, r: &mut Rng) -> Bsp {
        let mut t = vec![]; let c1 = self.bunt(r); let mut c2 = self.bunt(r); if c2.0 == c1.0 && r.p(0.7) { c2 = self.bunt(r); }
        let form = r.n(9); // 0-1 Kreis, 2-3 abgerundet, 4 Schild, 5 Sechseck, 6 Ring, 7-8 ohne
        let grad = form < 6 && r.p(0.4) && c1.0 != c2.0; let dirs = [0u16, 1, 2, 3, 8]; let di = r.n(5); let fuell = |t: &mut Vec<u16>| if grad { t.extend([GRAD, c1.1, c2.1, DIR0 + dirs[di]]) } else { t.extend([FILL, c1.1]) };
        let (fe, fd) = match form { 0 | 1 => { fuell(&mut t); t.extend([CIRCLE, num(120.0), num(120.0), num(112.0)]); ("round ", "rund") } 2 | 3 => { fuell(&mut t); t.extend([RECT, num(10.0), num(10.0), num(220.0), num(220.0), num(r.r(30.0, 64.0))]); ("rounded square ", "abgerundet quadratisch") }
            4 => { fuell(&mut t); t.extend([M, num(120.0), num(8.0), L, num(216.0), num(40.0), L, num(216.0), num(118.0), C, num(216.0), num(178.0), num(170.0), num(216.0), num(120.0), num(234.0), C, num(70.0), num(216.0), num(24.0), num(178.0), num(24.0), num(118.0), L, num(24.0), num(40.0), Z]); ("shield-shaped ", "schildförmig") }
            5 => { fuell(&mut t); t.extend([M, num(120.0), num(6.0), L, num(219.0), num(63.0), L, num(219.0), num(177.0), L, num(120.0), num(234.0), L, num(21.0), num(177.0), L, num(21.0), num(63.0), Z]); ("hexagonal ", "sechseckig") }
            6 => { t.extend([STROKE, c1.1, num(r.r(8.0, 16.0)), CIRCLE, num(120.0), num(120.0), num(108.0)]); ("round ", "rund") } _ => ("", "") };
        let voll = form < 6; let innen = if voll { if self.hell(c1.1) > 0.78 { PAL0 + 1 } else { PAL0 + 15 } } else { c1.1 }; let inn2 = if voll { innen } else if r.p(0.4) { c2.1 } else { c1.1 };
        // Inhalt
        let (be, bd, sy) = { let b = r.pick(&self.branche); let s = r.pick(&b.2).clone(); (b.0.clone(), b.1.clone(), s) }; let hs = |r: &mut Rng| -> usize { let v = &self.name[&sy]; let mut i = *r.pick(v); for _ in 0..8 { if self.it[i].mono && self.it[i].st == 5 { break; } i = *r.pick(v); } i };
        if form > 6 && !self.font.is_empty() && r.p(0.5) { // Zeichen links, Schriftzug rechts
            let si = ["ba", "ko", "li", "no", "va", "ri", "lu", "mi", "ta", "zo", "ne", "ora", "ex", "sol", "ven", "tek", "pix", "la", "do", "qu", "fy"]; let mut w = String::new(); while w.len() < 4 { w += r.pick(&si); } let w: String = w.to_uppercase().chars().take(7).collect(); let f = r.pick(&self.font).clone();
            let s = hs(r); let zc = if r.p(0.6) { c2 } else { c1 }; let q = varianten::zerlege(&self.setze(s, r.r(72.0, 92.0), 50.0, 120.0)); let mut q2 = vec![]; varianten::baue(&q, &mut q2); place(&q2, 1.0, 0.0, 0.0, Some(zc.1), 1.0, &mut t);
            if !self.wort(&f, &w, r.r(38.0, 52.0), 166.0, 142.0, 138.0, c1.1, &mut t) || t.len() > 880 { return self.logo(r); }
            let de = self.it[s].de.clone(); let g = self.it[s].ge; let dn = if de.is_empty() { sy.clone() } else { ein(&[], &de, g, true) };
            let det = format!("{} logo for {be} with {} on the left and the text {w} on the right", an(EN[c1.0]), an(&sy)); let det_de = format!("{} mit {dn} links und dem Schriftzug {w} rechts, für {bd}", ein(&[DE[c1.0]], "Logo", 'n', false));
            let p = match r.n(5) { 0 => det.clone(), 1 => det_de.clone(), 2 => format!("{w} logo"), 3 => format!("logo {w} with {sy}"), _ => format!("{w} logo, {}, horizontal", EN[c1.0]) };
            let bg = self.grund(r, &t); return Bsp { st: 9, prompt: p, main: format!("{w} logo"), det, main_de: format!("{w}-Logo"), det_de, bg, t, art: 3 }; }
        let art = r.n(10); let m_ = if voll { 0.66 } else { 0.9 }; let mitfirma = r.p(0.6); let fi_e = if mitfirma && art > 2 { format!(" for {be}") } else { String::new() }; let fi_d = if mitfirma && art > 2 { format!(" für {bd}") } else { String::new() };
        let farb_e = if form > 6 { format!("{} ", EN[c1.0]) } else if grad { format!("{} and {} gradient ", EN[c1.0], EN[c2.0]) } else { format!("{} ", EN[c1.0]) };
        let farb_d = if grad { format!(" mit Verlauf von {} zu {}", DE[c1.0], DE[c2.0]) } else { String::new() }; let kopf_d = ein(&[fd, if grad { "" } else { DE[c1.0] }], "Logo", 'n', false);
        let buch = |r: &mut Rng, n: usize| -> String { (0..n).map(|_| (b'A' + r.n(26) as u8) as char).collect() }; let bl = |w: &str, u: &str| -> String { liste(&w.chars().map(|c| c.to_string()).collect::<Vec<_>>(), u) };
        let sym = |s: usize, h: f32, cx: f32, un: f32, t: &mut Vec<u16>| { let rec = Some((0, inn2)); if self.it[s].mono { self.stell(s, h, cx, un, rec, t); } else { self.stell(s, h, cx, un, None, t); } };
        let (main, det, main_de, det_de, kurz) = if art <= 2 || (art <= 6 && r.p(0.55)) { let n = [1usize, 2, 2, 2, 3][r.n(5)]; let w = buch(r, n); let f = r.pick(&self.font).clone(); let mits = art > 2; let ob = r.p(0.75); let h = 200.0 * m_ * if mits { 0.5 } else { [0.95, 0.72, 0.52][n - 1] }; let un = if mits { if ob { 204.0 - 0.0 } else { 118.0 } } else { 120.0 + h / 2.0 }; let un = if mits && voll { if ob { 196.0 } else { 112.0 } } else { un };
                if !self.wort(&f, &w, h, 120.0, un, 230.0 * m_, innen, &mut t) { return self.logo(r); }
                let (ze, zd) = if mits { let s = hs(r); let hh = 200.0 * m_ * 0.42; sym(s, hh, 120.0, if ob { un - h - 10.0 } else { un + 10.0 + hh }, &mut t); let de = self.it[s].de.clone(); let g = self.it[s].ge; (format!(", with an abstract {} at the {}", sy, if ob { "top" } else { "bottom" }), format!(", mit {} {}", if de.is_empty() { sy.clone() } else { ein(&["abstrakt"], &de, g, true) }, if ob { "oben" } else { "unten" })) } else { (String::new(), String::new()) };
                let bu_e = if n == 1 { format!("letter {w}") } else { format!("letters {}", bl(&w, "and")) }; let bu_d = if n == 1 { format!("dem Buchstaben {w}") } else { format!("den Buchstaben {}", bl(&w, "und")) };
                (format!("{w} monogram"), format!("{}logo{fi_e} showing the {bu_e}{ze}", an(&format!("{fe}{farb_e}"))), format!("{w}-Monogramm"), format!("{kopf_d}{fi_d}{farb_d} mit {bu_d}{zd}"), format!("{w} monogram logo")) }
            else if art <= 8 || self.font.is_empty() { let s = hs(r); let h = 200.0 * m_; sym(s, h, 120.0, 120.0 + h / 2.0 * if self.it[s].bb[3] - self.it[s].bb[1] < 0.6 * (self.it[s].bb[2] - self.it[s].bb[0]) { 0.6 } else { 1.0 }, &mut t); let de = self.it[s].de.clone(); let g = self.it[s].ge; let dn = if de.is_empty() { sy.clone() } else { ein(&[], &de, g, true) };
                (format!("{sy} logo"), format!("{}logo{fi_e} showing {}", an(&format!("{fe}{farb_e}")), an(&sy)), format!("{}-Logo", if de.is_empty() { &sy } else { &de }), format!("{kopf_d}{fi_d}{farb_d} mit {dn}"), format!("{sy} logo")) }
            else { let si = ["ba", "ko", "li", "no", "va", "ri", "lu", "mi", "ta", "zo", "ne", "ora", "ex", "sol", "ven", "tek", "pix", "la", "do", "qu", "fy"]; let mut w = String::new(); while w.len() < 4 { w += r.pick(&si); } let w: String = w.to_uppercase().chars().take(8).collect(); let f = r.pick(&self.font).clone(); let mits = r.p(0.7); let h = 46.0 * if voll { 0.85 } else { 1.1 };
                if !self.wort(&f, &w, h, 120.0, if mits { if voll { 188.0 } else { 220.0 } } else { 120.0 + h / 2.0 }, if voll { 158.0 } else { 226.0 }, innen, &mut t) { return self.logo(r); } let (ze, zd) = if mits { let s = hs(r); let hh = if voll { 88.0 } else { 130.0 }; sym(s, hh, 120.0, if voll { 134.0 } else { 150.0 }, &mut t); let de = self.it[s].de.clone(); let g = self.it[s].ge; (format!(" and {} above it", an(&sy)), format!(" und {} darüber", if de.is_empty() { sy.clone() } else { ein(&[], &de, g, true) })) } else { (String::new(), String::new()) };
                (format!("{w} logo"), format!("{}logo{fi_e} with the text {w}{ze}", an(&format!("{fe}{farb_e}"))), format!("{w}-Logo"), format!("{kopf_d}{fi_d}{farb_d} mit dem Schriftzug {w}{zd}"), format!("logo {w}")) };
        if t.len() > 880 { return self.logo(r); }
        let p = match r.n(7) { 0 | 1 => det.clone(), 2 | 3 => det_de.clone(), 4 => kurz.clone(), 5 => main_de.clone(), _ => format!("{}, {}", kurz, EN[c1.0]) };
        Bsp { st: if r.p(0.1) { 0 } else { 9 }, prompt: p, main, det, main_de, det_de, bg: if voll { PAL0 + 15 } else { self.grund(r, &t) }, t, art: 3 }
    }
    /// abstrakte, drehsymmetrische Zeichen aus echten Kurven
    fn abstrakt(&self, r: &mut Rng) -> Bsp {
        let mut t = vec![]; let n = 3 + r.n(6); let c = self.bunt(r); let c2 = self.bunt(r); let zwei = r.p(0.45); let k = r.n(5); let zahl_e = ["three", "four", "five", "six", "seven", "eight"][n - 3]; let zahl_d = ["drei", "vier", "fünf", "sechs", "sieben", "acht"][n - 3];
        let (fe, fd) = if zwei && c.0 != c2.0 { (format!("{} and {}", EN[c.0], EN[c2.0]), format!("{} und {}", adj(DE[c.0], 'p', true), adj(DE[c2.0], 'p', true))) } else { (EN[c.0].to_string(), adj(DE[c.0], 'p', true)) }; let col = |i: usize| if zwei && i % 2 == 1 { c2.1 } else { c.1 };
        let rot = |p: [f32; 2], a: f32| -> [u16; 2] { let (s, q) = a.sin_cos(); [num(120.0 + p[0] * q - p[1] * s), num(120.0 + p[0] * s + p[1] * q)] }; let off = if r.p(0.5) { 0.0 } else { r.r(0.0, 1.0) };
        let (e, d) = match k {
            0 | 1 => { let (ri, ra) = (r.r(8.0, 34.0), r.r(92.0, 112.0)); let w = r.r(0.25, 0.62) * ra * 6.0 / n as f32; let sp = if k == 1 { r.r(18.0, 46.0) } else { 0.0 }; for i in 0..n { let a = (i as f32 + off) * std::f32::consts::TAU / n as f32; t.extend([FILL, col(i), M]); t.extend(rot([0.0, -ri], a)); t.push(C); t.extend(rot([w * 0.6 + sp, -(ri + (ra - ri) * 0.3)], a)); t.extend(rot([w * 0.7 + sp, -(ri + (ra - ri) * 0.8)], a)); t.extend(rot([sp * 0.6, -ra], a)); t.push(C); t.extend(rot([-w * 0.7 + sp, -(ri + (ra - ri) * 0.8)], a)); t.extend(rot([-w * 0.6 + sp, -(ri + (ra - ri) * 0.3)], a)); t.extend(rot([0.0, -ri], a)); t.push(Z); } if k == 0 { ("petals arranged in a circle", "Blütenblättern im Kreis") } else { ("curved blades forming a swirl", "geschwungenen Flügeln als Wirbel") } }
            2 => { let ra = r.r(58.0, 72.0); let q = r.r(20.0, 240.0 / n as f32 * 0.55).min(40.0); for i in 0..n { let a = (i as f32 + off) * std::f32::consts::TAU / n as f32; let p = rot([0.0, -ra], a); t.extend([FILL, col(i), CIRCLE, p[0], p[1], num(q)]); } ("dots arranged in a circle", "Punkten im Kreis") }
            3 => { let w = r.r(10.0, 18.0); let n = n.min(5); let st = (100.0 - 14.0) / n as f32; for i in 0..n { t.extend([STROKE, col(i), num(w.min(st * 0.7)), CIRCLE, num(120.0), num(120.0), num(100.0 - i as f32 * st)]); } let ze = ["three", "four", "five"][n - 3]; let zd = ["drei", "vier", "fünf"][n - 3]; let e = format!("an abstract logo of {ze} {fe} concentric rings"); let d = format!("ein abstraktes Logo aus {zd} {fd} konzentrischen Ringen"); return self.fertig(r, e, d, "concentric rings", "Ringe", t); }
            _ => { let n2 = n.min(6); let b = 200.0 / n2 as f32; let rr = r.r(0.0, b * 0.35); for i in 0..n2 { let h = 60.0 + 150.0 * (i as f32 + 1.0) / n2 as f32; rect(col(i), 20.0 + i as f32 * b, 225.0 - h, b * 0.74, h, rr, &mut t); } let ze = ["three", "four", "five", "six"][n2 - 3]; let zd = ["drei", "vier", "fünf", "sechs"][n2 - 3]; let e = format!("an abstract logo of {ze} {fe} rising bars"); let d = format!("ein abstraktes Logo aus {zd} {fd} aufsteigenden Balken"); return self.fertig(r, e, d, "rising bars", "Balken", t); } };
        self.fertig(r, format!("an abstract logo of {zahl_e} {fe} {e}"), format!("ein abstraktes Logo aus {zahl_d} {fd} {d}"), "abstract logo", "abstraktes Logo", t)
    }
    fn fertig(&self, r: &mut Rng, e: String, d: String, m: &str, md: &str, t: Vec<u16>) -> Bsp { Bsp { st: 9, prompt: if r.p(0.5) { e.clone() } else { d.clone() }, main: m.into(), det: e, main_de: md.into(), det_de: d, bg: self.grund(r, &t), t, art: 4 } }
    /// zwei Dinge nebeneinander
    fn paar(&self, r: &mut Rng) -> Bsp { loop { let k = [1usize, 2, 4, 5, 9, 10]; let (ka, kb) = (*r.pick(&k), *r.pick(&k)); let (a, b) = (self.motiv(r, ka), self.motiv(r, kb)); let (x, y) = (&self.it[a], &self.it[b]); if x.m == y.m || x.n + y.n > 640 || x.de.is_empty() || y.de.is_empty() || x.ge == '?' || y.ge == '?' { continue; } let mut t = vec![]; let (ca, cb) = (self.bunt(r), self.bunt(r)); let (ha, hb) = (r.r(80.0, 108.0), r.r(80.0, 108.0)); let ca = self.stell(a, ha, 62.0, 172.0, Some(ca), &mut t); let cb = self.stell(b, hb, 178.0, 172.0, Some(cb), &mut t);
        let det = format!("{} on the left next to {} on the right", an(&format!("{} {}", EN[ca], x.m)), an(&format!("{} {}", EN[cb], y.m))); let det_de = format!("{} links neben {} rechts", ein(&[DE[ca]], &x.de, x.ge, false), ein(&[DE[cb]], &y.de, y.ge, true));
        let p = match r.n(4) { 0 => det.clone(), 1 => det_de.clone(), 2 => format!("{} and {}", x.m, y.m), _ => format!("{} und {}", x.de, y.de) }; return Bsp { st: 7, prompt: p, main: format!("{} and {}", x.m, y.m), det, main_de: format!("{} und {}", x.de, y.de), det_de, bg: PAL0 + 15, t, art: 5 }; } }
    pub fn beispiel(&self, r: &mut Rng, b: bool) -> Bsp { let v = r.f(); // Grenzen: Einzelstueck, Variante, Szene, Logo, abstrakt, Paar
        let g = if b { [0.30, 0.62, 0.77, 0.94, 0.96] } else { [0.38, 0.73, 0.79, 0.94, 0.97] };
        if v < g[1] && v >= g[0] && self.varianten > 0 && !self.varlist.is_empty() { let k = r.u() % self.varianten; self.variante(k, b) }
        else if v < g[1] { let mut i = self.zieh(r); if b { for _ in 0..3 { if self.it[i].gut { break; } i = self.zieh(r); } } self.einzel(r, i, b) } else if v < g[2] { self.szene(r) } else if v < g[3] { self.logo(r) } else if v < g[4] { self.abstrakt(r) } else { self.paar(r) } }
}
pub fn bild(d: &Daten, b: &Bsp, px: u32, opt: &usvg::Options) -> Option<Vec<u8>> {
    let mut p = tiny_skia::Pixmap::new(px, px)?; let c = d.pal.rgb[(b.bg - PAL0) as usize]; p.fill(tiny_skia::Color::from_rgba8(c[0], c[1], c[2], 255));
    let t = usvg::Tree::from_str(&decode(&b.t, &d.pal), opt).ok()?; let s = px as f32 / 240.0; resvg::render(&t, tiny_skia::Transform::from_scale(s, s), &mut p.as_mut()); Some(p.data().chunks(4).flat_map(|c| [c[0], c[1], c[2]]).collect()) }
/// Endloser Strom fuer das Training. Satz: Laenge u32, dann Felder.
pub fn strom(d: &Daten, art: &str, seed: u64, px: u32, max: usize, alle: bool) {
    let opt = usvg::Options::default(); let out = std::io::stdout(); let mut o = std::io::BufWriter::with_capacity(1 << 20, out.lock()); let mut k = 0u64; let b = art == "B";
    loop { let n = 1024u64; let v: Vec<Vec<u8>> = (k..k + n).into_par_iter().filter_map(|i| { if alle && i as usize >= max { return None; } let mut r = Rng::new(seed.wrapping_mul(1_000_003).wrapping_add(i)); let e = if alle && !b { d.einzel(&mut r, d.val[i as usize % d.val.len()], b) } else { d.beispiel(&mut r, b) }; if e.t.len() > 900 { return None; }
            let mut q: Vec<u8> = vec![0; 4]; let s = |q: &mut Vec<u8>, s: &str| { q.extend((s.len() as u16).to_le_bytes()); q.extend(s.as_bytes()); };
            if b { q.push(e.art); s(&mut q, &e.main); s(&mut q, &e.det); s(&mut q, &e.main_de); s(&mut q, &e.det_de); q.extend(bild(d, &e, px, &opt)?); } else { q.extend(e.st.to_le_bytes()); s(&mut q, &e.prompt); for t in &e.t { q.extend(t.to_le_bytes()); } }
            let l = (q.len() - 4) as u32; q[..4].copy_from_slice(&l.to_le_bytes()); Some(q) }).collect();
        for q in v { if o.write_all(&q).is_err() { return; } } k += n; if max > 0 && k as usize >= max { let _ = o.flush(); return; } }
}
