// Template b: "Player-Kill". A white flash, the victim glows and cools down, two attackers dive in, edge-picture cut.
// Drawn flat; numbers are pixels of a 1920 x 1080 picture, times are those of the template (o = t + .333).
import { text, textWidth, draw, img, curve, seg, mix, clamp, hash, canvas } from '../index.js';
import { cut } from '../parts/kill.js';

const T = 2.03;
const rgb = (c, a = 1) => `rgba(${c.map(Math.round)},${a})`, blend = (a, b, k) => a.map((v, i) => mix(v, b[i], clamp(k)));
const path = (x, pts) => { x.beginPath(); for (const p of pts) x.lineTo(...p); x.closePath(); };
const poly = (x, col, pts) => { x.fillStyle = col; path(x, pts); x.fill(); };
const box = (x, col, X, Y, w, h) => { x.fillStyle = col; x.fillRect(X, Y, w, h); };

// --- the victim, as it stands at o = 1.63 ----------------------------------------------------
const HEAD = [[728, 520], [1158, 520], [1184, 600], [1190, 845], [1180, 918], [712, 918], [703, 845], [712, 560]];
const TORSO = [[712, 915], [1182, 915], [1215, 1160], [690, 1160]];
const ARM_L = [[548, 932], [714, 966], [700, 1160], [430, 1160]], ARM_R = [[1184, 944], [1325, 938], [1450, 1160], [1192, 1160]];
const BAND = [[785, 555], [890, 555], [890, 567], [998, 567], [998, 555], [1105, 555], [1105, 595], [1165, 595], [1165, 606], [1188, 606], [1188, 710], [1117, 710], [1117, 668], [1060, 668], [1060, 710], [1000, 710], [1000, 668], [887, 668], [887, 710], [830, 710], [830, 668], [773, 668], [773, 710], [716, 710], [712, 610], [728, 610], [728, 598], [785, 598]];
const CAP = [[838, 492], [1058, 492], [1058, 528], [998, 528], [998, 566], [892, 566], [892, 528], [838, 528]];
const MOUTH = [[830, 752], [888, 752], [888, 795], [1002, 795], [1002, 752], [1060, 752], [1060, 840], [830, 840]];
const BOW = [[770, 920], [895, 920], [895, 950], [1010, 950], [1010, 920], [1125, 920], [1125, 975], [1068, 975], [1068, 1074], [1012, 1074], [1012, 975], [888, 975], [888, 1074], [830, 1074], [830, 975], [770, 975]];

function victim(x, o, heat) {
  const k = curve(o, [.4, 1.45, .433, 1.3, .467, 1.2, .63, 1.14, .93, 1.067, 1.23, 1.03, 1.63, 1, 2.26, .96]);
  const Y = curve(o, [.4, 390, .433, 440, .467, 478, .63, 565, .83, 620, .93, 648, 1.03, 660, 1.23, 682, 1.43, 697, 1.63, 710, 1.83, 724, 2.0, 740, 2.26, 757]);
  x.save(); x.translate(945 + curve(o, [2.1, 0, 2.26, 55, 2.37, 66]), Y); x.scale(k, k); x.translate(-945, -710);
  // light from two sides: ice blue from the left, green from the right
  const two = (l, m, r) => { const g = x.createLinearGradient(700, 0, 1200, 0); g.addColorStop(.05, rgb(l)); g.addColorStop(.5, rgb(m)); g.addColorStop(.95, rgb(r)); return g; };
  const skin = two([62, 253, 255], [55, 254, 178], [45, 253, 126]);
  // glow around the body
  x.save(); x.shadowColor = rgb([60, 255, 235], .5 + .5 * heat); x.shadowBlur = (34 + 130 * heat) * k; for (const p of [HEAD, TORSO, ARM_L, ARM_R]) poly(x, skin, p); x.restore();
  poly(x, two([62, 252, 255], [42, 225, 170], [25, 160, 90]), TORSO); poly(x, 'rgba(0,30,20,.14)', TORSO);
  for (const [p, top, low] of [[ARM_L, [46, 254, 200], [26, 190, 128]], [ARM_R, [30, 165, 84], [16, 88, 68]]]) { const g = x.createLinearGradient(0, 940, 0, 1100); g.addColorStop(0, rgb(top)); g.addColorStop(1, rgb(low)); poly(x, g, p); }
  x.strokeStyle = 'rgba(190,255,250,.75)'; x.lineWidth = 5; for (const [a, b] of [[[548, 932], [430, 1160]], [[1325, 938], [1450, 1160]]]) { x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke(); }
  poly(x, skin, HEAD);
  const g = x.createLinearGradient(0, 520, 0, 700); g.addColorStop(0, 'rgba(75,250,255,.95)'); g.addColorStop(1, 'rgba(75,250,255,0)'); poly(x, g, HEAD);
  box(x, two([28, 160, 120], [30, 148, 88], [28, 134, 74]), 704, 842, 478, 76);
  // face, bow tie and the two small things at the foot; hidden while the picture is still overexposed
  x.save(); x.globalAlpha = 1 - clamp(heat * 1.25);
  box(x, '#2b4c44', 773, 710, 57, 43); box(x, '#2b4c44', 1060, 710, 57, 43); poly(x, '#224434', MOUTH); poly(x, '#123a34', BOW);
  box(x, '#c8641e', 1150, 1110, 62, 40); box(x, '#041c16', 700, 1090, 185, 60); x.restore();
  poly(x, two([73, 187, 251], [66, 170, 253], [56, 149, 254]), CAP);
  // overexposure: everything turns ice blue
  if (heat > 0) for (const p of [HEAD, TORSO, ARM_L, ARM_R, CAP]) poly(x, rgb([96, 255, 255], clamp(heat * 1.1) * .92), p);
  x.save(); x.shadowColor = rgb([225, 255, 255], .9); x.shadowBlur = (26 + 120 * heat) * k; poly(x, '#ffffff', BAND); x.restore();
  box(x, rgb([190, 252, 255], .8), 1112, 600, 44, 44); box(x, '#04211c', 1184, 708, 7, 92); box(x, '#04211c', 706, 712, 6, 66);
  if (heat > 0) {
    const R = x.createRadialGradient(945, 560, 30, 945, 560, 110 + 270 * heat * heat); R.addColorStop(0, rgb([255, 255, 255], clamp(heat * 1.4))); R.addColorStop(.6, rgb([255, 255, 255], clamp(heat * 1.2 - .1))); R.addColorStop(1, 'rgba(190,255,255,0)'); box(x, R, 500, 110, 900, 900);
    for (const X of [650, 1240]) { const G = x.createRadialGradient(X, 640, 0, X, 640, 170); G.addColorStop(0, rgb([60, 255, 60], clamp(heat * 1.6 - .8))); G.addColorStop(1, 'rgba(60,255,60,0)'); x.globalCompositeOperation = 'multiply'; box(x, G, X - 170, 470, 340, 340); x.globalCompositeOperation = 'source-over'; }
    for (const [X, Y] of [[660, 1060], [1250, 1050]]) { const G = x.createRadialGradient(X, Y, 0, X, Y, 190); G.addColorStop(0, rgb([20, 240, 20], clamp(heat * 2.2) * clamp((1 - heat) * 1.6))); G.addColorStop(1, 'rgba(20,240,20,0)'); box(x, G, X - 190, Y - 190, 380, 380); }
    box(x, rgb([255, 255, 255], clamp(heat * 2)), 1170, 1010, 84, 62);
  }
  x.restore();
  return { X: 945, top: Y - 218 * k, k };
}

// --- attackers -------------------------------------------------------------------------------
/** Flat limb with a darker side strip and a thin light edge. */
function limb(x, col, pts, side = .72, rim) {
  poly(x, rgb(col), pts); const [a, b, c, d] = pts; if (d) { const q = (p, r, k) => [mix(p[0], r[0], k), mix(p[1], r[1], k)]; poly(x, rgb(col.map(v => v * side)), [a, q(a, b, .26), q(d, c, .26), d]); }
  if (rim) { x.strokeStyle = rim; x.lineWidth = 3; x.beginPath(); x.moveTo(...c); x.lineTo(...(d || a)); x.stroke(); }
}
function mage(x, o, sword) {
  const lit = curve(o, [1.0, 0, 1.4, .12, 1.63, .38, 2.0, 1]), dim = curve(o, [.9, .72, 1.3, 1]);
  const col = (a, b, k = lit) => blend(a, b, k).map(v => v * dim), head = col([98, 22, 218], [236, 18, 244], lit * 1.7), body = col([92, 20, 228], [226, 22, 248]), far = col([76, 16, 214], [136, 20, 242]), rim = rgb([255, 130, 255], .25 + .5 * lit);
  limb(x, far, [[268, 632], [358, 660], [250, 874], [176, 842]], .8, rim); limb(x, far, [[374, 640], [466, 656], [446, 746], [362, 730]], .8, rim); poly(x, rgb(blend(far, [255, 60, 255], lit * .5)), [[374, 640], [466, 656], [452, 712], [368, 696]]);
  limb(x, far, [[284, 400], [342, 434], [188, 614], [132, 560]], .8, rim);
  limb(x, body, [[334, 444], [502, 488], [458, 664], [262, 628]], .8);
  limb(x, head, [[370, 328], [530, 376], [502, 492], [342, 440]], .84);
  x.save(); x.translate(370, 328); x.rotate(.29); const dark = rgb(head.map(v => v * .28)); box(x, dark, 8, 44, 17, 18); box(x, dark, 128, 46, 17, 18); box(x, dark, 44, 66, 17, 34); box(x, dark, 44, 84, 74, 17); box(x, dark, 100, 66, 18, 34);
  const gold = rgb([255, 214, 70].map(v => v * mix(.8, 1, dim))); box(x, gold, 0, -18, 166, 22); for (const [a, h] of [[0, 20], [46, 14], [88, 14], [142, 22]]) box(x, gold, a, -18 - h, 24, h); box(x, '#ffe98a', 58, -18, 20, 12); x.restore();
  // raised arm and sword swing down at the end
  x.save(); x.translate(530, 472); x.rotate(curve(o, [1.8, 0, 2.0, .12, 2.2, .55, 2.26, .85, 2.37, 1.35])); x.translate(-530, -472);
  limb(x, far.map((v, i) => mix(v, body[i], .5)), [[546, 250], [646, 270], [590, 492], [506, 468]], .8, rim);
  // the blade points up and to the left and keeps doing so while the arm turns
  x.save(); x.translate(586, 262); x.rotate(-1.75 - .6 * curve(o, [1.8, 0, 2.0, .12, 2.2, .55, 2.26, .85, 2.37, 1.35])); x.imageSmoothingEnabled = false; x.shadowColor = 'rgba(70,255,240,.55)'; x.shadowBlur = 18; x.drawImage(sword, -50, -250, 300, 300); x.restore(); x.restore();
}
function knight(x, o) {
  const dim = curve(o, [.9, .6, 1.2, .85, 1.5, 1]), c = a => a.map(v => v * dim), red = c([222, 22, 32]), deep = c([150, 8, 20]), white = c([246, 242, 244]), black = c([34, 28, 34]);
  limb(x, black, [[1626, 664], [1700, 640], [1748, 752], [1686, 776]]); limb(x, white, [[1668, 766], [1746, 746], [1776, 808], [1710, 832]], .85);
  limb(x, deep, [[1556, 600], [1672, 566], [1706, 660], [1612, 690]]);
  limb(x, red, [[1466, 494], [1636, 404], [1690, 590], [1530, 660]], .66);
  limb(x, white, [[1514, 616], [1594, 606], [1612, 692], [1532, 702]], .85);
  // head: dark hair, pale face, red crown
  limb(x, c([66, 58, 64]), [[1446, 372], [1584, 322], [1624, 432], [1482, 486]], .75);
  x.save(); x.translate(1446, 372); x.rotate(-.34); box(x, rgb(white), 8, 74, 138, 46); for (const [a, b] of [[8, 56], [60, 58], [124, 54]]) box(x, rgb(white), a, b, 22, 22); box(x, rgb(red), 34, 76, 22, 18); box(x, rgb(red), 96, 76, 22, 18); box(x, rgb(c([60, 10, 14])), 62, 102, 30, 8);
  box(x, rgb(red), -2, -14, 152, 22); for (const [a, h] of [[-2, 18], [40, 14], [82, 14], [126, 20]]) box(x, rgb(red), a, -14 - h, 24, h); x.restore();
  // trident arm
  x.save(); x.translate(1640, 450); x.rotate(curve(o, [1.9, 0, 2.2, .07, 2.37, .4])); x.translate(-1640, -450);
  const P = (s, n) => [1662 + s * .72 - n * .69, 450 - s * .69 - n * .72];
  for (let i = -3; i < 13; i++) { const [X, Y] = P(i * 19, i % 2 * 4); box(x, rgb(c(i % 2 ? [44, 150, 130] : [110, 225, 200])), X - 12, Y - 12, 23, 23); }
  x.save(); x.shadowColor = 'rgba(230,255,255,.6)'; x.shadowBlur = 14; for (const [s, n] of [[236, -42], [256, -42], [276, -40], [296, -36], [236, -22], [236, 0], [258, 0], [280, 0], [302, 0], [324, 0], [346, 2], [236, 22], [236, 42], [258, 44], [278, 44], [298, 40]]) { const [X, Y] = P(s, n); box(x, rgb(white), X - 11, Y - 11, 22, 22); } x.restore();
  limb(x, red, [[1636, 396], [1706, 438], [1608, 534], [1556, 482]], .7); x.restore();
  poly(x, rgb(white), [[1660, 418], [1690, 406], [1704, 436], [1674, 448]]);
  limb(x, red, [[1622, 500], [1694, 476], [1748, 560], [1700, 584]], .7); poly(x, rgb(white), [[1694, 522], [1726, 510], [1742, 548], [1710, 560]]);
}
/** Head positions of the two, as [time, x, y] in the template. */
const L_AT = [.9, -170, 460, 1.033, 40, 436, 1.133, 207, 420, 1.233, 278, 386, 1.433, 362, 374, 1.633, 440, 400, 1.833, 466, 378, 2.0, 495, 350, 2.1, 494, 342, 2.2, 468, 320, 2.26, 420, 316, 2.37, 405, 318];
const R_AT = [.9, 2120, 440, 1.033, 1945, 420, 1.133, 1800, 380, 1.233, 1695, 386, 1.433, 1612, 388, 1.633, 1533, 399, 1.833, 1484, 384, 2.0, 1468, 362, 2.1, 1458, 336, 2.2, 1420, 318, 2.26, 1420, 306, 2.37, 1430, 300];
const where = (K, o) => [1, 2].map(n => curve(o, K.filter((_, i) => i % 3 === 0 || i % 3 === n)));

// --- backdrop ---------------------------------------------------------------------------------
/** A dark place seen from above, only a hint behind everything: stairs, arches, a few lamps. */
const backdrop = () => draw(1920, 1080, x => {
  x.filter = 'blur(5px)';
  const stairs = (X, Y, dx, dy, n, w, v) => { for (let i = 0; i < n; i++) { box(x, `rgb(${v + 20},${v + 24},${v + 22})`, X + i * dx, Y + i * dy, w, 14); box(x, `rgb(${v - 8},${v - 4},${v - 6})`, X + i * dx, Y + i * dy + 14, w, 22); } };
  for (let i = 0; i < 420; i++) { const X = hash(i, 1) * 1920, Y = hash(i, 2) ** 1.6 * 620, v = 16 + hash(i, 3) * 26; box(x, `rgba(${v},${v + 6},${v + 2},.7)`, X, Y, 40 + 60 * hash(i, 4), 26 + 34 * hash(i, 5)); }
  stairs(820, 40, -46, 28, 8, 170, 40); stairs(560, 20, -40, 30, 7, 150, 30); stairs(1520, 60, -38, 40, 7, 190, 48); stairs(300, -10, -34, 30, 8, 120, 26); stairs(1720, 110, 34, 18, 6, 180, 34);
  for (const [X, Y, w, h, v] of [[640, 130, 190, 230, 44], [860, 30, 210, 250, 52], [1070, 120, 80, 260, 40], [1640, 10, 90, 170, 46]]) { box(x, `rgb(${v},${v + 5},${v + 3})`, X, Y, w, h); box(x, `rgb(${v - 26},${v - 22},${v - 22})`, X + w * .25, Y + h * .25, w * .5, h * .75); box(x, `rgb(${v + 14},${v + 18},${v + 16})`, X - 8, Y, w + 16, 16); }
  box(x, '#4a5666', 915, 90, 55, 170); box(x, '#3c3658', 1250, 100, 110, 120);
  for (const [X, Y, c] of [[1440, 50, '#8a6a30'], [1600, 95, '#74581e'], [1500, 20, '#5a4a26'], [330, 60, '#2c4430']]) for (let i = 0; i < 14; i++) box(x, c, X + hash(i, X) * 80 - 30, Y + hash(i, Y) * 40 - 15, 18, 16);
  x.filter = 'blur(30px)'; poly(x, 'rgba(223,232,224,.12)', [[1180, -40], [1300, -40], [1010, 470], [820, 470]]);
  x.filter = 'none'; x.globalCompositeOperation = 'destination-out';
  const g = x.createLinearGradient(0, 80, 0, 720); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.45, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,1)'); box(x, g, 0, 0, 1920, 1080);
});

export default {
  title: 'Player-Kill', group: 'Nachgemacht: Clips', w: 1920, h: 1080, fps: 30, dur: T, gap: .5, samples: 10, clear: true, text: { name: 'Username' }, img: ['items/diamond_sword'], geo: [],
  sound: [{ t: 0, syn: 'hit', vol: .7 }, { t: 0, syn: 'boom', vol: .5 }, { t: .02, id: 'beacon.activate', vol: .3, pitch: 1.6 }, { t: .5, syn: 'whoosh', dur: .5, vol: .5, pan: -.5 }, { t: .55, syn: 'whoosh', dur: .5, vol: .5, pan: .5, to: 2000 }, { t: 1.72, syn: 'whoosh', dur: .3, vol: .9, to: 4200 }, { t: 1.93, id: 'game.player.attack.strong', vol: 1 }, { t: 1.95, id: 'item.trident.hit', vol: .8 }],
  async make({ stage: st }) {
    const bg = backdrop(), sword = img('items/diamond_sword'), sheet = canvas(1920, 1080);
    st.layer((x, t, W) => {
      const o = t + .333, heat = curve(o, [.36, 1.2, .4, 1, .433, .58, .467, .36, .5, .22, .55, .09, .63, 0]);
      x.save(); x.scale(W / 1920, W / 1920);
      const grey = curve(o, [.37, 100, .4, 80, .425, 8, .46, 5, .6, 10, 1.0, 17]); box(x, `rgb(${grey},${grey},${grey})`, 0, 0, 1920, 1080);
      x.save(); x.globalAlpha = seg(o, .7, 1.3, 'inOutSine'); if (t >= T - 2 / 30) x.filter = 'brightness(2.6) contrast(1.3)'; // so that the edge picture shows the place
      x.drawImage(bg, 0, 0); x.filter = 'none';
      x.restore();
      // drifting green dust
      if (o > .45) for (let i = 0; i < 260; i++) { const X = (hash(i, 3) * 2000 + t * (14 + 20 * hash(i, 7))) % 1960 - 20, Y = 1100 - (hash(i, 4) * 1150 + t * (28 + 40 * hash(i, 6))) % 1130, s = 3 + 8 * hash(i, 5) ** 3, a = (.14 + .5 * hash(i, 8) ** 2) * (.6 + .4 * Math.sin(t * 4 + i)) * clamp(Math.hypot((X - 945) / 800, (Y - 700) / 600) * 1.6 - .2); box(x, rgb([70, 230, 150], a), X, Y, s, s); }
      // soft light around the victim
      const R = x.createRadialGradient(945, 800, 150, 945, 800, 640); R.addColorStop(0, 'rgba(70,200,180,.2)'); R.addColorStop(1, 'rgba(70,200,180,0)'); box(x, R, 0, 0, 1920, 1080);
      // attackers, each with a soft glow of their own colour
      if (o > .92) for (const [at, who, glow] of [[L_AT, mage, [150, 30, 255]], [R_AT, knight, [255, 30, 50]]]) {
        const [X, Y] = where(at, o), ref = who === mage ? [440, 400] : [1533, 399], k = curve(o, [.9, .94, 1.63, 1, 2.3, 1.04]), s = sheet.getContext('2d'); s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, 1920, 1080);
        s.translate(X, Y); s.scale(k, k); s.rotate(Math.sin(o * 5 + ref[0]) * .02); s.translate(-ref[0], -ref[1]); who(s, o, sword);
        x.save(); x.shadowColor = rgb(glow, .55); x.shadowBlur = 40 * W / 1920; x.drawImage(sheet, 0, 0); x.restore();
      }
      const v = victim(x, o, heat);
      // name tag over the head
      const a = o < .43 ? 0 : 1 - seg(o, 1.23, 1.6, 'linear'); if (a > 0) {
        const n = [...this.text.name].length ? textWidth(this.text.name) : 1, s = Math.min(9.6 * v.k / 1.067, 640 / n), Y = curve(o, [.43, 40, .467, 93, .63, 204, .83, 282, .93, 308, 1.03, 330, 1.23, 355, 1.433, 370, 1.63, 385]);
        x.globalAlpha = a; box(x, rgb([8, 10, 12], .45 * (1 - clamp(heat * 2))), 955 - n * s / 2 - 6 * s, Y - 5.4 * s, n * s + 12 * s, 10.8 * s); text(x, this.text.name, 955, Y - 3.5 * s, s, { color: '#eef2f4', align: 'center' }); x.globalAlpha = 1;
      }
      x.restore();
    });
    return t => {
      Object.assign(st.post, { bloom: .12 + .5 * curve(t + .333, [.36, 1, .433, .25, .63, 0]), thr: .9, vig: .1, tone: 0, grain: .01, sat: 1 });
      if (t < .034) Object.assign(st.post, { fade: [1, 1, 1, 1], cover: true }); cut(st, t, T);
    };
  }
};
