//! Farbige Varianten echter Icons: App-Icon, Abzeichen, Pastell, Verlauf, geteilte Flaeche, Ring, Blase, mehrfarbig, Schatten.
//! Variante v ist fest bestimmt (gleiche Nummer -> gleiches SVG), damit der Datensatz zaehl- und wiederholbar ist.
use super::*;

/// Farbton h (24 Stueck) in Helligkeitsstufe li (0 dunkel ... 11 sehr hell)
pub fn ton(h: usize, li: usize) -> u16 { PAL0 + 16 + ((h % 24) * 12 + li) as u16 }
const WEISS: u16 = PAL0 + 15;

/// eine Zeichenebene: Malbefehl und die Formen, die er faerbt (Loecher haengen an ihrer Form)
pub struct Form { pub mal: Vec<u16>, pub f: Vec<u16> }
pub fn zerlege(t: &[u16]) -> Vec<Form> {
    let mut out: Vec<Form> = vec![]; let mut mal: Vec<u16> = vec![]; let mut i = 0; let mut loch = false;
    let op = |k: usize| k < t.len() && (OP0..DIR0).contains(&t[k]);
    while i < t.len() {
        let k = t[i];
        let n = match k {
            FILL => 2 + op(i + 2) as usize, GRAD => 4 + op(i + 4) as usize, STROKE | STROKEB => 3 + op(i + 2) as usize,
            CIRCLE => 4, ELLIPSE => 5, RECT => 6, M | L => 3, C => 7, _ => 1 };
        let e = (i + n).min(t.len());
        match k {
            FILL | GRAD | STROKE | STROKEB => { if i == 0 || ![FILL, GRAD, STROKE, STROKEB].contains(&mal.first().copied().unwrap_or(0)) || out.last().map(|f| f.mal == mal).unwrap_or(true) { mal.clear(); } mal.extend(&t[i..e]); }
            HOLE => { loch = true; if let Some(f) = out.last_mut() { f.f.push(HOLE); } }
            M | CIRCLE | ELLIPSE | RECT => { if loch && !out.is_empty() { out.last_mut().unwrap().f.extend(&t[i..e]); } else { out.push(Form { mal: mal.clone(), f: t[i..e].to_vec() }); } loch = false; }
            _ => { if let Some(f) = out.last_mut() { f.f.extend(&t[i..e]); } }
        }
        i = e;
    }
    out
}
/// Formen wieder zusammensetzen; gleiche Malbefehle hintereinander nur einmal
pub fn baue(v: &[Form], out: &mut Vec<u16>) { let mut letzter: &[u16] = &[]; for f in v { if f.mal != letzter { out.extend(&f.mal); letzter = &f.mal; } out.extend(&f.f); } }
/// ersetzt die Farbe jedes Malbefehls (Deckkraft und Strichbreite bleiben); verlauf = (Farbe 2, Richtung) nur fuer Flaechen
fn male(mal: &[u16], farbe: u16, verlauf: Option<(u16, u16)>) -> Vec<u16> {
    let mut out = vec![]; let mut i = 0;
    while i < mal.len() {
        let k = mal[i]; let op = |j: usize| mal.get(j).map(|v| (OP0..DIR0).contains(v)).unwrap_or(false);
        match k {
            FILL => { let o = op(i + 2); match verlauf { Some((c2, d)) => out.extend([GRAD, farbe, c2, DIR0 + d]), None => out.extend([FILL, farbe]) } if o { out.push(mal[i + 2]); } i += 2 + o as usize; }
            GRAD => { let o = op(i + 4); match verlauf { Some((c2, d)) => out.extend([GRAD, farbe, c2, DIR0 + d]), None => out.extend([FILL, farbe]) } if o { out.push(mal[i + 4]); } i += 4 + o as usize; }
            STROKE | STROKEB => { let o = op(i + 2); out.extend([k, farbe]); if o { out.push(mal[i + 2]); } out.push(mal[i + 2 + o as usize]); i += 3 + o as usize; }
            _ => i += 1 }
    }
    out
}
fn umfaerben(t: &[u16], farbe: u16, verlauf: Option<(u16, u16)>, out: &mut Vec<u16>) { let mut v = zerlege(t); for f in v.iter_mut() { f.mal = male(&f.mal, farbe, verlauf); } baue(&v, out); }
/// unregelmaessige, weiche Flaeche um die Mitte
fn blase(r: &mut Rng, farbe: u16, t: &mut Vec<u16>) {
    let n = 6 + r.n(3); let start = r.r(0.0, 1.0); let p: Vec<[f32; 2]> = (0..n).map(|i| { let a = (i as f32 + start) * std::f32::consts::TAU / n as f32; let l = r.r(92.0, 114.0); [120.0 + l * a.cos(), 120.0 + l * a.sin()] }).collect();
    t.extend([FILL, farbe, M, num(p[0][0]), num(p[0][1])]);
    for i in 0..n { let (a, b, c, d) = (p[(i + n - 1) % n], p[i], p[(i + 1) % n], p[(i + 2) % n]);
        t.extend([C, num(b[0] + (c[0] - a[0]) / 5.0), num(b[1] + (c[1] - a[1]) / 5.0), num(c[0] - (d[0] - b[0]) / 5.0), num(c[1] - (d[1] - b[1]) / 5.0), num(c[0]), num(c[1])]); }
    t.push(Z);
}
impl Daten {
    fn fname(&self, t: u16) -> usize { farbname(self.pal.rgb[(t - PAL0) as usize]) }
    /// Icon i auf Groesse `gross` mit Mitte (cx, cy) als Tokens (noch in Originalfarbe)
    pub(super) fn setze(&self, i: usize, gross: f32, cx: f32, cy: f32) -> Vec<u16> {
        let x = &self.it[i]; let b = x.bb; let s = gross / (b[2] - b[0]).max(b[3] - b[1]).max(24.0); let mut o = vec![]; place(self.tok(i), s, cx - (b[0] + b[2]) / 2.0 * s, cy - (b[1] + b[3]) / 2.0 * s, None, 1.0, &mut o); o }
    pub fn variante(&self, v: u64, bild: bool) -> Bsp {
        let mut r = Rng::new(0x5EED_0000_0000u64.wrapping_add(v));
        let i = self.varlist[r.n(self.varlist.len())]; let x = &self.it[i];
        let h = r.n(24); let h2 = (h + *r.pick(&[1usize, 2, 2, 3, 3, 4, 20, 21, 22])) % 24; let vivid = *r.pick(&[2usize, 4, 4, 6, 6, 7]); let dir = *r.pick(&[0u16, 1, 1, 2, 2, 3, 8]);
        let (c1, c2) = (ton(h, vivid), ton(h2, *r.pick(&[4usize, 6, 7])));
        let hell_c1 = self.hell(c1) > 0.76; let vorn = if hell_c1 { ton(h, *r.pick(&[0usize, 1])) } else { WEISS };
        let mut t = vec![]; let st; let mut art = r.n(100);
        let formen = zerlege(self.tok(i)).len();
        let strich = self.tok(i).first().map(|k| *k == STROKE || *k == STROKEB).unwrap_or(false);
        if art >= 90 && (formen < 3 || formen > 40) { art = 58; }   // mehrfarbig braucht mehrere Teile
        if (55..66).contains(&art) && strich { art = r.n(55); }      // Striche koennen keinen Verlauf tragen
        let name = |t: u16| EN[self.fname(t)]; let de_n = |t: u16| DE[self.fname(t)];
        let obj = if !x.r.is_empty() && x.r.split_whitespace().count() <= 4 { x.r.clone() } else { x.m.clone() };
        let hat_de = !x.de.is_empty() && x.ge != '?';
        let ding = if x.gut { obj.clone() } else { format!("{obj} symbol") };   // "a white alcohol" waere schief
        let de_obj = |a: &str, dat: bool| if hat_de { ein(&[a], &x.de, x.ge, dat) } else { let w = if a.is_empty() { String::new() } else { format!("{} ", adj(a, 'n', dat)) }; format!("{}{w}Icon ({})", if dat { "einem " } else { "ein " }, x.m) };
        let zwei = |a: u16, b: u16, und: &str| if self.fname(a) == self.fname(b) { EN[self.fname(a)].to_string() } else { format!("{} {und} {}", name(a), name(b)) };
        let zwei_de = |a: u16, b: u16| if self.fname(a) == self.fname(b) { format!("mit {}em Verlauf", DE[self.fname(a)]) } else { format!("mit Verlauf von {} nach {}", de_n(a), de_n(b)) };
        let (det, det_de, kurz): (String, String, String);
        match art {
            0..=23 => { // App-Icon: abgerundetes Quadrat
                let grad = r.p(0.62); if grad { t.extend([GRAD, c1, c2, DIR0 + dir]); } else { t.extend([FILL, c1]); }
                t.extend([RECT, num(10.0), num(10.0), num(220.0), num(220.0), num(r.r(36.0, 68.0))]);
                umfaerben(&self.setze(i, r.r(118.0, 152.0), 120.0, 120.0), vorn, None, &mut t); st = 9;
                det = if grad { format!("a rounded square app icon with a {} gradient showing {}", zwei(c1, c2, "to"), an(&format!("{} {ding}", name(vorn)))) } else { format!("{} rounded square app icon showing {}", an(name(c1)), an(&format!("{} {ding}", name(vorn)))) };
                det_de = if grad { format!("ein abgerundetes App-Icon {} mit {}", zwei_de(c1, c2), de_obj(DE[self.fname(vorn)], true)) } else { format!("ein abgerundetes App-Icon in {} mit {}", de_n(c1), de_obj(DE[self.fname(vorn)], true)) };
                kurz = format!("{obj} app icon"); }
            24..=39 => { // rundes Abzeichen
                let grad = r.p(0.45); if grad { t.extend([GRAD, c1, c2, DIR0 + dir]); } else { t.extend([FILL, c1]); }
                t.extend([CIRCLE, num(120.0), num(120.0), num(r.r(104.0, 116.0))]);
                umfaerben(&self.setze(i, r.r(104.0, 134.0), 120.0, 120.0), vorn, None, &mut t); st = 9;
                det = if grad { format!("a round badge with a {} gradient showing {}", zwei(c1, c2, "to"), an(&format!("{} {ding}", name(vorn)))) } else { format!("a round {} badge with {}", name(c1), an(&format!("{} {ding}", name(vorn)))) };
                det_de = if grad { format!("ein rundes Abzeichen {} mit {}", zwei_de(c1, c2), de_obj(DE[self.fname(vorn)], true)) } else { format!("ein rundes Abzeichen in {} mit {}", de_n(c1), de_obj(DE[self.fname(vorn)], true)) };
                kurz = format!("round {obj} logo"); }
            40..=54 => { // Pastell: heller Grund, kraeftiges Icon
                let grund = ton(h, *r.pick(&[10usize, 11, 11])); let vg = ton(h, *r.pick(&[1usize, 2, 4])); let form = r.n(3);
                let (fe, fd) = match form { 0 => { t.extend([FILL, grund, CIRCLE, num(120.0), num(120.0), num(112.0)]); ("circle", "Kreis") } 1 => { t.extend([FILL, grund, RECT, num(10.0), num(10.0), num(220.0), num(220.0), num(r.r(30.0, 60.0))]); ("rounded square", "Quadrat") } _ => { t.extend([FILL, grund, RECT, num(0.0), num(0.0), num(240.0), num(240.0), num(0.0)]); ("background", "Hintergrund") } };
                umfaerben(&self.setze(i, r.r(112.0, 148.0), 120.0, 120.0), vg, None, &mut t); st = 7;
                det = format!("{} icon on a light {} {fe}", an(&format!("{} {obj}", name(vg))), name(grund));
                det_de = format!("{} auf hellem {fd} in {}", de_obj(DE[self.fname(vg)], false), de_n(grund));
                kurz = format!("{} {obj} icon", name(vg)); }
            55..=65 => { // Verlauf im Icon selbst
                umfaerben(&self.setze(i, r.r(190.0, 222.0), 120.0, 120.0), c1, Some((c2, dir)), &mut t); st = 7;
                det = format!("{} icon with a {} gradient", an(&obj), zwei(c1, c2, "to"));
                det_de = format!("{} {}", de_obj("", false), zwei_de(c1, c2));
                kurz = format!("{obj} gradient icon"); }
            66..=71 => { // diagonal geteilte Flaeche
                let b = ton(h2, *r.pick(&[1usize, 2, 4])); let a = ton(h, *r.pick(&[4usize, 6]));
                t.extend([FILL, a, RECT, num(0.0), num(0.0), num(240.0), num(240.0), num(0.0)]);
                if r.p(0.5) { t.extend([FILL, b, M, num(0.0), num(240.0), L, num(240.0), num(0.0), L, num(240.0), num(240.0), Z]); } else { t.extend([FILL, b, M, num(0.0), num(0.0), L, num(240.0), num(240.0), L, num(0.0), num(240.0), Z]); }
                umfaerben(&self.setze(i, r.r(128.0, 158.0), 120.0, 120.0), WEISS, None, &mut t); st = 9;
                det = format!("a white {obj} icon on a square split diagonally into {}", zwei(a, b, "and"));
                det_de = format!("{} auf einem diagonal geteilten Quadrat in {} und {}", de_obj("weiß", false), de_n(a), de_n(b));
                kurz = format!("{obj} logo, {}", zwei(a, b, "and")); }
            72..=78 => { // Ring
                let f = ton(h, *r.pick(&[2usize, 4, 4, 6])); let f2 = if r.p(0.3) { ton(h2, 4) } else { f };
                t.extend([STROKE, f2, num(r.r(8.0, 15.0)), CIRCLE, num(120.0), num(120.0), num(106.0)]);
                umfaerben(&self.setze(i, r.r(100.0, 130.0), 120.0, 120.0), f, None, &mut t); st = 9;
                det = format!("{} icon inside {} ring", an(&format!("{} {obj}", name(f))), an(name(f2)));
                det_de = format!("{} in einem Ring in {}", de_obj(DE[self.fname(f)], false), de_n(f2));
                kurz = format!("{obj} logo in a ring"); }
            79..=85 => { // weiche Blase
                let pastell = r.p(0.55); let grund = if pastell { ton(h, *r.pick(&[10usize, 11])) } else { c1 }; let vg = if pastell { ton(h2, *r.pick(&[1usize, 2, 4])) } else { vorn };
                blase(&mut r, grund, &mut t); umfaerben(&self.setze(i, r.r(100.0, 134.0), 120.0, 120.0), vg, None, &mut t); st = 9;
                det = format!("{} icon on a soft {} blob shape", an(&format!("{} {obj}", name(vg))), name(grund));
                det_de = format!("{} auf einer weichen Form in {}", de_obj(DE[self.fname(vg)], false), de_n(grund));
                kurz = format!("{obj} sticker"); }
            86..=89 => { // farbiger Schlagschatten
                let vg = ton(h, *r.pick(&[4usize, 6, 7])); let s = ton(h2, *r.pick(&[1usize, 2])); let g = r.r(176.0, 204.0); let o = r.r(8.0, 15.0);
                umfaerben(&self.setze(i, g, 120.0 + o / 2.0, 120.0 + o / 2.0), s, None, &mut t); umfaerben(&self.setze(i, g, 120.0 - o / 2.0, 120.0 - o / 2.0), vg, None, &mut t); st = 7;
                det = format!("{} icon with {} drop shadow", an(&format!("{} {obj}", name(vg))), an(name(s)));
                det_de = format!("{} mit Schlagschatten in {}", de_obj(DE[self.fname(vg)], false), de_n(s));
                kurz = format!("{obj} 3d icon"); }
            _ => { // mehrfarbig: jede Form bekommt eine Farbe der Palette, die groesste die Hauptfarbe
                let mut f = zerlege(&self.setze(i, r.r(190.0, 222.0), 120.0, 120.0));
                let schritt = *r.pick(&[3usize, 4, 6, 8]); let farben = [ton(h, vivid), ton(h + schritt, *r.pick(&[4usize, 6, 7])), ton(h + 2 * schritt, *r.pick(&[2usize, 4, 7, 8]))];
                let mut ord: Vec<usize> = (0..f.len()).collect(); let fl: Vec<f32> = f.iter().map(|f| { let mut q = vec![FILL, CUR]; q.extend(&f.f); let b = bbox(&q); (b[2] - b[0]).max(1.0) * (b[3] - b[1]).max(1.0) }).collect(); ord.sort_by(|a, b| fl[*b].total_cmp(&fl[*a]));
                for (rang, k) in ord.iter().enumerate() { let c = farben[if rang == 0 { 0 } else { 1 + (rang - 1) % 2 }]; f[*k].mal = male(&f[*k].mal, c, None); }
                baue(&f, &mut t); st = 7;
                let namen: Vec<String> = { let mut v: Vec<String> = vec![]; for c in farben { let n = name(c).to_string(); if !v.contains(&n) { v.push(n); } } v };
                let namen_de: Vec<String> = { let mut v: Vec<String> = vec![]; for c in farben { let n = de_n(c).to_string(); if !v.contains(&n) { v.push(n); } } v };
                det = format!("a colorful {obj} icon in {}", liste(&namen, "and"));
                det_de = format!("{} in {}", de_obj("bunt", false), liste(&namen_de, "und"));
                kurz = format!("colorful {obj}"); }
        }
        let prompt = match r.n(8) { 0 | 1 => det.clone(), 2 => det_de.clone(), 3 => kurz.clone(), 4 => format!("{obj} {}", *r.pick(&["icon", "logo", "symbol"])), 5 => format!("{}, {}", x.m, if art < 24 { "app icon" } else if art < 55 { "badge" } else { "colorful" }),
            6 => if hat_de { format!("{} {}", x.de, *r.pick(&["Logo", "Icon", "App-Icon"])) } else { format!("{obj} icon") }, _ => if hat_de { format!("{}, {}", x.de, de_n(c1)) } else { format!("{obj}, {}", name(c1)) } };
        let bg = if bild && art >= 55 && !(66..72).contains(&art) { self.grund(&mut r, &t) } else { WEISS };
        Bsp { st: if r.p(0.08) { 0 } else { st }, prompt, main: x.m.clone(), det, main_de: if x.de.is_empty() { x.m.clone() } else { x.de.clone() }, det_de, bg, t, art: 6 }
    }
}
