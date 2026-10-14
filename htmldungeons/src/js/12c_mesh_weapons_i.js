// Pixel-Symbole (16x16) je Waffenart, mit Variante (b.variant) und Waffenfarben. Aufruf aus ICON.get (60_ui_core.js) über ICON_PAINT[Art].
// P: {px, line, rect, col, metal, wood, acc, glow, dark, b}. Griff unten links, Spitze oben rechts.
function iconTone(hex, k) { const c = hexRGB(hex).map((v) => clamp(k > 0 ? v + (1 - v) * k : v * (1 + k), 0, 1)); return '#' + c.map((v) => ('0' + Math.round(v * 255).toString(16)).slice(-2)).join(''); }
(function () {
  const V = (P) => (P.b && typeof P.b.variant === 'number' ? P.b.variant : 0), U = (P) => !!(P.b && P.b.unique);
  const hl = (P) => iconTone(P.metal, 0.5), sh = (P) => iconTone(P.metal, -0.3), gw = (P) => iconTone(P.glow, 0.25);
  const hilt = (P, x0, y0, x1, y1) => { P.line(x0, y0, x1, y1, P.wood); P.px(x0, y0, P.acc); };
  ICON_PAINT.schwert = (P) => {
    const v = V(P), { px, line } = P;
    hilt(P, 2, 14, 4, 12);
    line(3, 11, 6, 14, P.acc);
    if (v === 2) { [[5, 11], [6, 10], [7, 9], [8, 8], [9, 6], [10, 5], [11, 4], [12, 3], [13, 2], [14, 1]].forEach(([x, y], i) => { px(x, y, i % 2 ? hl(P) : P.metal); px(x + 1, y, sh(P)); }); }
    else { line(5, 11, 13, 3, P.metal); line(6, 11, 13, 4, hl(P)); line(5, 10, 12, 3, sh(P)); if (v === 1) line(4, 10, 11, 3, P.metal); px(14, 2, hl(P)); }
    if (v === 3 || U(P)) { px(4, 12, gw(P)); px(8, 8, gw(P)); px(10, 6, gw(P)); }
  };
  ICON_PAINT.axt = (P) => {
    const v = V(P), { px, line, rect } = P;
    line(3, 14, 10, 4, P.wood); line(4, 14, 11, 4, iconTone(P.wood, -0.2));
    if (v === 1 || v === 3) { rect(8, 1, 3, 6, P.metal); rect(11, 2, 2, 4, P.metal); rect(4, 2, 4, 5, P.metal); px(13, 3, hl(P)); px(13, 4, hl(P)); px(3, 4, hl(P)); px(3, 5, hl(P)); }
    else { rect(9, 2, 4, 6, P.metal); px(13, 3, hl(P)); px(13, 4, hl(P)); px(13, 5, hl(P)); rect(8, 3, 1, 4, sh(P)); if (v === 2) rect(10, 8, 3, 2, P.metal); }
    if (v === 3 || U(P)) px(10, 5, gw(P));
  };
  ICON_PAINT.hammer = (P) => {
    const v = V(P), { px, line, rect } = P;
    line(3, 14, 9, 6, P.wood); line(4, 14, 10, 6, iconTone(P.wood, -0.2));
    if (v === 2) { rect(6, 1, 8, 6, P.metal); rect(6, 1, 8, 1, hl(P)); rect(9, 2, 1, 4, sh(P)); px(7, 3, sh(P)); px(12, 4, sh(P)); }
    else { rect(7, 2, 6, 5, P.metal); rect(7, 2, 6, 1, hl(P)); rect(9, 2, 2, 5, sh(P)); if (v === 1) line(6, 4, 3, 3, hl(P)); }
    if (v === 3 || U(P)) { px(13, 4, gw(P)); px(6, 4, gw(P)); line(7, 7, 12, 7, P.acc); }
  };
  ICON_PAINT.dolche = (P) => {
    const v = V(P), { px, line } = P;
    const one = (dx, dy) => {
      line(2 + dx, 13 + dy, 3 + dx, 12 + dy, P.wood); line(3 + dx, 10 + dy, 5 + dx, 12 + dy, P.acc);
      if (v === 1) [[5, 10], [6, 9], [7, 8], [8, 6], [9, 4]].forEach(([x, y]) => px(x + dx, y + dy, P.metal)); else line(4 + dx, 11 + dy, 9 + dx, 5 + dy, P.metal);
      line(5 + dx, 11 + dy, 9 + dx, 6 + dy, hl(P)); if (v === 3 || U(P)) px(7 + dx, 8 + dy, gw(P));
    };
    one(0, 0); one(5, -1);
  };
  ICON_PAINT.speer = (P) => {
    const v = V(P), { px, line } = P;
    line(1, 14, 11, 4, P.wood); line(2, 14, 12, 4, iconTone(P.wood, -0.2));
    if (v === 2) { line(11, 5, 14, 2, P.metal); line(9, 3, 12, 0, P.metal); line(13, 7, 15, 5, P.metal); line(9, 5, 14, 5, sh(P)); }
    else if (v === 1) { line(11, 4, 14, 1, P.metal); line(10, 3, 12, 5, hl(P)); px(14, 2, hl(P)); px(9, 5, P.metal); px(12, 6, P.metal); }
    else if (v === 3) { line(11, 5, 14, 2, P.metal); line(12, 5, 15, 3, hl(P)); px(15, 2, hl(P)); px(11, 4, P.acc); }
    else { line(11, 5, 14, 2, P.metal); px(12, 3, hl(P)); px(13, 4, hl(P)); px(10, 6, P.acc); px(9, 7, P.acc); }
    if (U(P)) px(12, 4, gw(P));
  };
  ICON_PAINT.sense = (P) => {
    const v = V(P), { px, line } = P;
    line(4, 14, 9, 2, P.wood); line(5, 14, 10, 2, iconTone(P.wood, -0.2));
    [[9, 2], [8, 1], [6, 1], [4, 2], [3, 4]].forEach(([x, y], i) => { px(x, y, i % 2 ? hl(P) : P.metal); px(x, y + 1, sh(P)); });
    if (v === 1) [[10, 2], [12, 1], [14, 2], [15, 4]].forEach(([x, y]) => { px(x, y, P.metal); px(x, y + 1, sh(P)); });
    if (v === 2) { px(9, 1, P.acc); px(10, 1, '#e8e0d0'); px(10, 2, '#e8e0d0'); }
    if (v === 3 || U(P)) px(10, 3, gw(P));
  };
  ICON_PAINT.stab = (P) => {
    const v = V(P), { px, line, rect } = P;
    line(3, 14, 10, 5, P.wood); line(4, 14, 11, 5, iconTone(P.wood, -0.2)); line(5, 11, 7, 13, P.acc);
    const g = P.glow;
    if (v === 1) { line(11, 4, 11, 0, gw(P)); line(12, 4, 12, 1, g); px(10, 2, g); px(13, 3, g); px(11, 0, '#ffffff'); }
    else if (v === 2) { rect(9, 1, 4, 4, '#3a5a2a'); rect(10, 2, 2, 2, gw(P)); px(8, 3, '#5a8a3a'); px(13, 2, '#5a8a3a'); px(10, 0, '#5a8a3a'); }
    else if (v === 3) { for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; px(Math.round(11 + Math.cos(a) * 3), Math.round(3 + Math.sin(a) * 3), P.acc); } rect(10, 2, 2, 2, gw(P)); px(10, 2, '#ffffff'); }
    else { rect(10, 2, 3, 3, P.wood); px(11, 3, P.acc); px(7, 9, '#c8a070'); px(6, 10, '#c8a070'); }
  };
  ICON_PAINT.klauen = (P) => {
    const v = V(P), { px, line, rect } = P;
    rect(3, 12, 9, 3, v === 1 ? '#d8d0b8' : '#6a5a4a'); rect(3, 12, 9, 1, v === 1 ? '#f0e8d0' : P.acc);
    for (let k = 0; k < 3; k++) {
      const x = 4 + k * 3;
      if (v === 2) { line(x, 11, x + 1, 5, P.metal); line(x + 1, 5, x + 3, 3, hl(P)); }
      else if (v === 1) { line(x, 11, x + 1, 4, '#ece4cc'); px(x + 1, 3, '#ffffff'); }
      else { line(x, 11, x + 2, 3, P.metal); px(x + 1, 11, hl(P)); px(x + 2, 3, hl(P)); }
      if (v === 3 || U(P)) px(x + 1, 7, gw(P));
    }
  };
  ICON_PAINT.keule = (P) => {
    const v = V(P), { px, line, rect } = P;
    line(3, 14, 8, 8, P.wood); line(4, 14, 9, 8, iconTone(P.wood, -0.2));
    if (v === 3) { rect(8, 2, 6, 6, P.metal); [[7, 1], [14, 1], [7, 8], [14, 8], [10, 0], [11, 9], [15, 4], [6, 5]].forEach(([x, y]) => px(x, y, hl(P))); px(10, 4, gw(P)); }
    else if (v === 2) { rect(8, 2, 5, 6, P.metal); line(7, 3, 7, 7, hl(P)); line(13, 3, 13, 7, hl(P)); px(10, 1, hl(P)); px(10, 8, sh(P)); }
    else if (v === 1) { rect(7, 3, 6, 5, P.wood); [[6, 3], [13, 3], [6, 7], [13, 7], [9, 2], [10, 8]].forEach(([x, y]) => px(x, y, P.metal)); }
    else { rect(7, 3, 5, 6, P.wood); rect(8, 3, 3, 1, iconTone(P.wood, 0.25)); px(9, 6, iconTone(P.wood, -0.35)); }
  };
  ICON_PAINT.faust = (P) => {
    const v = V(P), { px, rect } = P;
    const body = v === 1 || v === 3 ? P.metal : v === 2 ? P.wood : '#e8dcc0';
    rect(4, 6, 8, 7, body); rect(4, 6, 8, 1, iconTone(body, 0.35)); rect(3, 8, 1, 4, iconTone(body, -0.2));
    for (let k = 0; k < 4; k++) rect(4 + k * 2, 4, 2, 3, iconTone(body, k % 2 ? -0.1 : 0.1));
    rect(4, 12, 8, 2, v === 0 ? P.acc : P.dark);
    if (v === 1) for (let k = 0; k < 4; k++) px(4 + k * 2, 3, hl(P));
    if (v === 2) for (let k = 0; k < 4; k++) px(5 + k * 2, 2, '#f0e8d0');
    if (v === 3 || U(P)) for (let k = 0; k < 3; k++) px(5 + k * 2, 5, gw(P));
  };
  ICON_PAINT.bogen = (P) => {
    const v = V(P), { px, line } = P;
    for (let k = 0; k <= 12; k++) { const a = k / 12 * Math.PI, x = Math.round(10 - Math.sin(a) * (v === 1 ? 4 : 5)), y = 1 + k; px(x, y, P.wood); if (v === 2 && k % 3 === 1) px(x + 1, y, P.acc); }
    line(10, 1, 10, 13, v === 3 || U(P) ? gw(P) : '#eeeeee');
    px(10, 0, P.acc); px(10, 14, P.acc);
    line(4, 7, 13, 7, '#c8a878'); px(14, 7, P.metal); px(3, 6, '#e05050'); px(3, 8, '#e05050');
  };
  ICON_PAINT.langbogen = (P) => {
    const v = V(P), { px, line } = P;
    for (let k = 0; k <= 14; k++) { const a = k / 14 * Math.PI, x = Math.round(9 - Math.sin(a) * 4), y = k; px(x, y, P.wood); px(x - 1, y, iconTone(P.wood, -0.3)); if (v === 2 && k % 4 === 2) px(x + 1, y, P.acc); }
    line(9, 0, 9, 14, v === 3 || U(P) ? gw(P) : '#eeeeee');
    line(2, 7, 13, 7, '#c8a878'); px(14, 7, P.metal); px(1, 6, '#e05050'); px(1, 8, '#e05050');
  };
  ICON_PAINT.armbrust = (P) => {
    const v = V(P), { px, line, rect } = P;
    rect(7, 3, 2, 11, P.wood); rect(6, 13, 4, 2, iconTone(P.wood, -0.3));
    const arm = v === 1 ? P.metal : P.wood;
    line(1, 5, 7, 3, arm); line(15, 5, 9, 3, arm); px(1, 6, P.acc); px(14, 6, P.acc);
    line(2, 6, 8, 10, '#eeeeee'); line(14, 6, 8, 10, '#eeeeee');
    line(8, 1, 8, 8, P.metal); px(8, 0, hl(P));
    if (v === 2) rect(9, 5, 3, 6, iconTone(P.wood, -0.35));
    if (v === 3 || U(P)) { px(8, 6, gw(P)); px(8, 9, gw(P)); }
  };
  ICON_PAINT.schild = (P) => {
    const v = V(P), { px, rect } = P;
    if (v === 0) { for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) if (Math.hypot(x - 7.5, y - 7.5) < 6) px(x, y, P.wood); rect(6, 6, 4, 4, P.metal); px(7, 7, hl(P)); }
    else { rect(3, 2, 10, 8, P.metal); rect(4, 10, 8, 2, P.metal); rect(6, 12, 4, 2, P.metal); rect(7, 2, 2, 11, P.acc); rect(3, 5, 10, 2, P.acc); }
    if (v === 3 || U(P)) px(8, 6, gw(P));
  };
  ICON_PAINT.fackel = (P) => {
    const { px, line, rect } = P;
    line(5, 14, 8, 7, P.wood); line(6, 14, 9, 7, iconTone(P.wood, -0.2));
    rect(7, 5, 4, 3, '#3a2a22');
    const f = V(P) === 3 ? ['#4a8aff', '#a8d8ff', '#ffffff'] : ['#ff7a20', '#ffc040', '#fff0a0'];
    rect(7, 3, 4, 3, f[0]); rect(8, 2, 2, 3, f[1]); px(9, 1, f[1]); px(9, 3, f[2]);
  };
})();
