// Template b: "Player-Kill". A white flash, the victim glows and cools down, two attackers dive in, edge-picture cut.
// Drawn flat; numbers are pixels of a 1920 x 1080 picture, times are those of the template (o = t + .333).
import { text, textWidth, draw, img, curve, seg, mix, clamp, hash, canvas } from '../index.js';
import { cut } from '../parts/kill.js';
import { mage, knight, blade, FIRST } from '../parts/duel.js';

const T = 2.03;
const rgb = (c, a = 1) => `rgba(${c.map(Math.round)},${a})`, blend = (a, b, k) => a.map((v, i) => mix(v, b[i], clamp(k)));
const path = (x, pts) => { x.beginPath(); for (const p of pts) x.lineTo(...p); x.closePath(); };
const poly = (x, col, pts) => { x.fillStyle = col; path(x, pts); x.fill(); };
const box = (x, col, X, Y, w, h) => { x.fillStyle = col; x.fillRect(X, Y, w, h); };

// --- the victim ------------------------------------------------------------------------------
// Corners measured at o = .56 and at o = 1.63; in between the camera backs away, so the corners follow the size.
const V = {
  head: [[[698, 296], [1180, 296], [1189, 415], [1207, 709], [1196, 782], [684, 782], [665, 709], [689, 415]], [[733, 521], [1148, 521], [1155, 600], [1174, 837], [1165, 920], [711, 920], [700, 837], [725, 600]]],
  jaw: [[[665, 709], [1207, 709], [1196, 782], [684, 782]], [[700, 837], [1174, 837], [1165, 920], [711, 920]]],
  torso: [[[684, 782], [1196, 782], [1209, 804], [1290, 1300], [613, 1300]], [[715, 920], [1165, 920], [1176, 943], [1230, 1200], [684, 1200]]],
  armL: [[[499, 784], [678, 816], [664, 848], [613, 1300], [65, 1300]], [[552, 932], [711, 959], [694, 993], [684, 1200], [391, 1200]]],
  fold: [[[678, 816], [664, 848], [450, 1300], [613, 1300]], [[711, 959], [694, 993], [590, 1200], [684, 1200]]],
  armR: [[[1209, 804], [1365, 790], [1794, 1300], [1290, 1300]], [[1176, 943], [1317, 936], [1466, 1200], [1230, 1200]]],
  cap: [[[816, 269], [1071, 269], [1073, 316], [1001, 316], [999, 366], [877, 366], [877, 316], [816, 316]], [[834, 495], [1054, 495], [1055, 531], [994, 531], [994, 571], [887, 571], [887, 531], [834, 531]]],
  band: [[[754, 345], [814, 345], [814, 365], [1061, 365], [1061, 345], [1122, 345], [1124, 391], [1185, 391], [1189, 417], [1211, 419], [1209, 471], [1193, 471], [1189, 542], [1134, 542], [1129, 489], [1064, 489], [1070, 542], [1002, 542], [1001, 489], [874, 489], [874, 542], [808, 542], [810, 489], [744, 489], [740, 542], [677, 542], [679, 472], [670, 472], [676, 417], [689, 417], [690, 391], [754, 391]],
    [[780, 558], [834, 558], [834, 570], [1044, 570], [1044, 558], [1098, 558], [1098, 594], [1155, 594], [1156, 609], [1174, 609], [1174, 648], [1156, 648], [1158, 709], [1106, 709], [1104, 670], [1049, 670], [1049, 709], [995, 709], [995, 670], [882, 670], [882, 709], [826, 709], [826, 670], [771, 670], [769, 709], [713, 709], [717, 648], [710, 648], [713, 609], [725, 609], [725, 594], [780, 594]]],
  patch: [[[1077, 391], [1124, 391], [1126, 437], [1078, 437]], [[1061, 594], [1098, 594], [1099, 631], [1062, 631]]],
  eyeL: [[[743, 542], [808, 542], [805, 597], [740, 597]], [[767, 709], [826, 709], [824, 751], [766, 751]]], eyeR: [[[1068, 542], [1133, 542], [1135, 597], [1070, 597]], [[1052, 709], [1108, 709], [1110, 751], [1054, 751]]],
  mouth: [[[805, 597], [871, 597], [870, 652], [1003, 652], [1003, 597], [1070, 597], [1073, 709], [801, 709]], [[824, 751], [880, 751], [880, 794], [996, 794], [996, 751], [1054, 751], [1056, 837], [819, 837]]],
  nose: [[[871, 597], [1003, 597], [1003, 652], [870, 652]], [[880, 751], [996, 751], [996, 794], [880, 794]]],
  bow: [[[751, 782], [881, 782], [881, 805], [1011, 805], [1011, 782], [1143, 782], [1151, 897], [1084, 897], [1084, 944], [1014, 944], [1014, 850], [878, 850], [875, 944], [806, 944], [806, 897], [742, 897]], [[775, 920], [888, 920], [888, 950], [1003, 950], [1003, 920], [1118, 920], [1126, 1029], [1068, 1029], [1068, 1070], [1006, 1070], [1006, 989], [884, 989], [884, 1070], [823, 1070], [823, 1029], [764, 1029]]],
  belt: [[[656, 996], [873, 996], [873, 1050], [946, 1050], [946, 1300], [613, 1300]], [[694, 1117], [882, 1117], [882, 1164], [946, 1164], [946, 1200], [684, 1200]]], gem: [[[1162, 996], [1236, 996], [1239, 1050], [1164, 1050]], [[1136, 1117], [1200, 1117], [1203, 1164], [1138, 1164]]],
  gapR: [[[1195, 472], [1209, 472], [1214, 526], [1201, 604]], [[1160, 649], [1174, 649], [1180, 696], [1170, 770]]], gapL: [[[671, 472], [680, 472], [675, 552]], [[710, 649], [718, 649], [709, 713]]], lock: [[[1211, 472], [1221, 526], [1204, 613], [1219, 630], [1223, 678], [1213, 754]], [[1176, 648], [1185, 696], [1172, 782], [1187, 800], [1189, 843], [1181, 895]]]
};
const size = o => curve(o, [.4, 1.45, .433, 1.3, .467, 1.2, .56, 1.162, .63, 1.14, .93, 1.067, 1.23, 1.03, 1.63, 1, 2.26, .96]), high = o => curve(o, [.4, 390, .433, 440, .467, 478, .56, 530, .63, 565, .83, 620, .93, 648, 1.03, 660, 1.23, 682, 1.43, 697, 1.63, 710, 1.83, 724, 2.0, 740, 2.26, 757]);

function victim(x, o, heat) {
  const k = size(o), Y = high(o), w = clamp((size(.56) - k) / (size(.56) - 1)), p = n => V[n][0].map(([a, b], i) => [mix((a - 945) / size(.56) + 945, V[n][1][i][0], w), mix((b - high(.56)) / size(.56) + 710, V[n][1][i][1], w)]), hot = 1 - w;
  x.save(); x.translate(945, Y); x.scale(k, k); x.translate(-945, -710);
  // light from two sides: ice blue from the left, green from the right
  const two = (l, m, r) => { const g = x.createLinearGradient(700, 0, 1190, 0); g.addColorStop(.05, rgb(l)); g.addColorStop(.5, rgb(m)); g.addColorStop(.95, rgb(r)); return g; }, down = (y0, y1, ...c) => { const g = x.createLinearGradient(0, y0, 0, y1); c.forEach((v, i) => g.addColorStop(i / (c.length - 1), rgb(v))); return g; }, fade = (y0, y1, c, a, b) => { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, rgb(c, a)); g.addColorStop(1, rgb(c, b)); return g; };
  const skin = two([58, 253, 255], [56, 254, 180], [36, 253, 104]), head = p('head'), torso = p('torso'), armL = p('armL'), armR = p('armR'), cap = p('cap'), band = p('band');
  // glow around the body
  x.save(); x.shadowColor = rgb([60, 255, 235], .16 + .84 * heat); x.shadowBlur = (20 + 14 * hot + 130 * heat) * k; for (const q of [head, torso, armL, armR]) poly(x, skin, q); x.restore();
  poly(x, two([58, 252, 250], [40, 240, 160], [30, 214, 100]), torso); poly(x, fade(950, 1190, [14, 96, 80], 0, .75), torso);
  poly(x, down(930, 1160, [50, 255, 224], [34, 250, 160], [26, 146, 112], [22, 110, 100]), armL); poly(x, rgb(blend([14, 98, 58], [26, 176, 108], hot)), p('fold')); poly(x, down(930, 1170, blend([46, 212, 78], [28, 222, 150], hot), [24, 142, 88], [20, 104, 96]), armR);
  x.lineJoin = 'round'; x.strokeStyle = rgb([130, 255, 250], .85 * (1 - clamp(heat * 1.5))); x.lineWidth = 3; for (const q of [[armL[4], armL[0], armL[1]], [armR[0], armR[1], armR[2]]]) { x.beginPath(); for (const v of q) x.lineTo(...v); x.stroke(); }
  poly(x, skin, head); poly(x, fade(520, 700, [75, 250, 255], .95, 0), head);
  poly(x, two(blend([32, 160, 112], [26, 212, 166], hot), blend([30, 150, 88], [24, 208, 146], hot), blend([28, 136, 72], [22, 200, 126], hot)), p('jaw'));
  // face, bow tie and the two small things at the foot; hidden while the picture is still overexposed
  const nose = x.createLinearGradient(870, 0, 1000, 0); nose.addColorStop(0, 'rgba(54,240,250,.9)'); nose.addColorStop(1, 'rgba(54,250,190,.3)'); poly(x, nose, p('nose'));
  x.save(); x.globalAlpha = 1 - clamp(heat * 1.25);
  poly(x, rgb(blend([16, 62, 58], [40, 116, 114], hot)), p('eyeL')); poly(x, rgb(blend([20, 52, 36], [32, 92, 72], hot)), p('eyeR')); poly(x, rgb(blend([28, 72, 46], [32, 124, 96], hot)), p('mouth')); poly(x, two(blend([10, 54, 54], [18, 126, 122], hot), blend([8, 38, 32], [18, 108, 92], hot), blend([10, 48, 36], [18, 104, 78], hot)), p('bow'));
  poly(x, '#a8501c', p('gem')); poly(x, '#04150f', p('belt')); x.restore();
  poly(x, two([73, 187, 251], [66, 170, 253], [56, 149, 254]), cap);
  // overexposure: everything turns ice blue
  if (heat > 0) for (const q of [head, torso, armL, armR, cap]) poly(x, rgb(blend([20, 246, 250], [96, 255, 255], heat * 2 - 1), clamp(heat * 1.8) * .92), q);
  if (heat > .2 && heat < .8) poly(x, rgb([60, 214, 60], .75 * clamp((.8 - heat) * 5) * clamp((heat - .2) * 8)), p('mouth'));
  x.save(); x.shadowColor = rgb([225, 255, 255], .9); x.shadowBlur = (10 + 16 * hot + 120 * heat) * k; poly(x, '#ffffff', band); x.restore();
  poly(x, rgb([214, 253, 255], .8), p('patch')); x.globalAlpha = 1 - clamp(heat * 2); poly(x, '#04130f', p('gapR')); poly(x, '#04130f', p('gapL')); x.strokeStyle = 'rgba(110,255,240,.95)'; x.lineWidth = 4; x.beginPath(); for (const v of p('lock')) x.lineTo(...v); x.stroke(); x.globalAlpha = 1;
  if (heat > 0) {
    const R = x.createRadialGradient(945, 560, 30, 945, 560, 110 + 270 * heat * heat); R.addColorStop(0, rgb([255, 255, 255], clamp(heat * 2.4 - .95))); R.addColorStop(.6, rgb([255, 255, 255], clamp(heat * 2.4 - 1.1))); R.addColorStop(1, 'rgba(190,255,255,0)'); box(x, R, 500, 110, 900, 900);
    for (const X of [650, 1240]) { const G = x.createRadialGradient(X, 640, 0, X, 640, 170); G.addColorStop(0, rgb([60, 255, 60], clamp(heat * 1.2 - .7))); G.addColorStop(1, 'rgba(60,255,60,0)'); x.globalCompositeOperation = 'multiply'; box(x, G, X - 170, 470, 340, 340); x.globalCompositeOperation = 'source-over'; }
    for (const [X, Z] of [[720, 1185], [1030, 1170]]) { const G = x.createRadialGradient(X, Z, 0, X, Z, 190); G.addColorStop(0, rgb([20, 240, 20], clamp(heat * 1.7) * clamp((1 - heat) * 1.6) * .8)); G.addColorStop(1, 'rgba(20,240,20,0)'); box(x, G, X - 190, Z - 190, 380, 380); }
    x.save(); x.filter = `blur(${5 * k}px)`; poly(x, rgb([255, 255, 255], clamp((heat - .4) * 3)), p('gem')); x.restore();
  }
  x.restore();
  return { X: 945, top: Y - 218 * k, k };
}

// --- attackers -------------------------------------------------------------------------------
/** Way of the two before their first measured moment, as [time, x, y] of the head. */
const L_AT = [.9, -170, 460, 1.033, 40, 436, 1.1, 158, 389, 1.233, 278, 386], R_AT = [.9, 2120, 440, 1.033, 1945, 420, 1.1, 1846, 393, 1.233, 1677, 384];
const where = (K, o) => [1, 2].map(n => curve(o, K.filter((_, i) => i % 3 === 0 || i % 3 === n)));

// --- backdrop ---------------------------------------------------------------------------------
/** A dark hall seen from above, only a hint behind everything: two stepped arches, a stair on the right, lamps, a beam of light, leaves on the left. */
const backdrop = () => draw(1920, 1080, x => {
  x.filter = 'blur(3px)'; const b = (c, k, X, Y, w, h) => box(x, rgb(c.map(v => v * k)), X, Y, w, h);
  // floor and walls: broad patches, warm on the right, violet at the top, green on the left
  for (let i = 0; i < 520; i++) { const X = hash(i, 1) * 1920, Y = hash(i, 2) ** 1.5 * 640, k = .3 + .45 * hash(i, 3), c = X < 220 ? [22, 44, 26] : X > 1250 ? [62, 44, 46] : Y < 120 ? [54, 40, 52] : [38, 40, 42]; x.globalAlpha = .55; b(c, k * 1.25, X - 40, Y - 20, 30 + 70 * hash(i, 4), 20 + 40 * hash(i, 5)); } x.globalAlpha = 1;
  for (let i = 0; i < 26; i++) b([70, 50, 62], .4 + .4 * hash(i, 21), 190 + i * 13, -10 + 8 * hash(i, 22), 11, 60 + 70 * hash(i, 23)); for (let i = 0; i < 30; i++) b([92, 68, 74], .35 + .5 * hash(i, 24), 1240 + i * 15, 0, 12, 40 + 60 * hash(i, 25));
  for (let i = 0; i < 120; i++) b([30, 66, 34], .4 + .8 * hash(i, 26), hash(i, 27) * 190 - 20, hash(i, 28) * 330, 16, 16);
  // steps that climb and fall: [x, y, step across, step down, number, width]
  const steps = (X, Y, dx, dy, n, w, k = 1) => { for (let i = 0; i < n; i++) { b([104, 104, 98], k, X + i * dx, Y + i * dy, w, 9); b([26, 27, 28], k, X + i * dx, Y + i * dy + 9, w, 13); } };
  steps(900, 14, -19, 17, 8, 96); steps(958, 14, 19, 17, 8, 92); b([36, 40, 46], 1, 850, 90, 190, 130); b([84, 98, 128], 1, 906, 84, 26, 170); b([128, 140, 150], 1, 914, 96, 10, 60); b([66, 80, 104], 1, 940, 120, 20, 120);
  steps(500, 46, -26, 19, 11, 104, .95); steps(560, 40, 24, 14, 4, 90, .8); steps(620, 96, 30, 16, 4, 70, .6); steps(1440, 150, -22, 18, 7, 120, .9); steps(1500, 130, 34, 12, 6, 90, .7); steps(1700, 150, 40, 14, 5, 110, .6);
  for (let i = 0; i < 40; i++) b([72, 72, 112], .6 + .6 * hash(i, 31), 1400 + hash(i, 32) * 190, 110 + hash(i, 33) * 90, 16, 14);
  for (const [X, Y] of [[1424, 62], [1640, 112]]) { b([70, 52, 34], 1, X - 60, Y + 22, 130, 16); for (let i = 0; i < 18; i++) b([200, 138, 42], .4 + .7 * hash(i, X), X - 44 + hash(i, 41) * 76, Y - 14 + hash(i, 42) * 30, 16, 14); }
  // beam from the top
  x.filter = 'blur(26px)'; poly(x, 'rgba(226,214,206,.2)', [[1180, -60], [1390, -60], [1080, 420], [900, 400]]); poly(x, 'rgba(70,170,170,.13)', [[820, 300], [1080, 300], [1160, 560], [740, 560]]);
  x.filter = 'none'; x.globalCompositeOperation = 'destination-out';
  const g = x.createLinearGradient(0, 60, 0, 760); g.addColorStop(0, 'rgba(0,0,0,.12)'); g.addColorStop(.4, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,1)'); box(x, g, 0, 0, 1920, 1080);
});

export default {
  title: 'Player-Kill', group: 'Nachgemacht: Clips', w: 1920, h: 1080, fps: 30, dur: T, gap: .5, samples: 10, clear: true, text: { name: 'Username' }, img: ['items/diamond_sword'], geo: [],
  sound: [{ t: 0, syn: 'hit', vol: .7 }, { t: 0, syn: 'boom', vol: .5 }, { t: .02, id: 'beacon.activate', vol: .3, pitch: 1.6 }, { t: .5, syn: 'whoosh', dur: .5, vol: .5, pan: -.5 }, { t: .55, syn: 'whoosh', dur: .5, vol: .5, pan: .5, to: 2000 }, { t: 1.72, syn: 'whoosh', dur: .3, vol: .9, to: 4200 }, { t: 1.93, id: 'game.player.attack.strong', vol: 1 }, { t: 1.95, id: 'item.trident.hit', vol: .8 }],
  async make({ stage: st }) {
    const bg = backdrop(), sword = blade(img('items/diamond_sword')), sheet = canvas(1920, 1080);
    st.layer((x, t, W) => {
      const o = t + .333, heat = curve(o, [.36, 1.2, .4, 1, .433, .58, .467, .36, .5, .22, .55, .09, .63, 0]);
      x.save(); x.scale(W / 1920, W / 1920);
      const grey = curve(o, [.37, 100, .4, 80, .425, 8, .46, 5, .6, 10, 1.0, 17]); box(x, `rgb(${grey},${grey},${grey})`, 0, 0, 1920, 1080);
      x.save(); x.globalAlpha = seg(o, .7, 1.3, 'inOutSine'); if (t >= T - 2 / 30) x.filter = `brightness(${t < T - 1 / 30 ? 1.3 : 2.2}) contrast(1.3)`; // so that the edge picture shows the place
      x.drawImage(bg, 0, 0); x.filter = 'none';
      x.restore();
      // drifting green dust
      if (o > .45) for (let i = 0; i < 260; i++) { const X = (hash(i, 3) * 2000 + t * (14 + 20 * hash(i, 7))) % 1960 - 20, Y = 1100 - (hash(i, 4) * 1150 + t * (28 + 40 * hash(i, 6))) % 1130, s = 3 + 9 * hash(i, 5) ** 3, a = (.1 + .34 * hash(i, 8) ** 2) * (.6 + .4 * Math.sin(t * 4 + i)) * clamp(Math.hypot((X - 945) / 800, (Y - 700) / 600) * 1.6 - .2) * (t < T - 1 / 30 ? 1 : 2.5); box(x, rgb([70, 230, 150], a), X, Y, s, s); }
      // soft light around the victim
      const R = x.createRadialGradient(945, 800, 150, 945, 800, 640); R.addColorStop(0, 'rgba(70,200,180,.2)'); R.addColorStop(1, 'rgba(70,200,180,0)'); box(x, R, 0, 0, 1920, 1080);
      // attackers, each with a soft glow of their own colour
      if (o > .92) for (const [at, who, glow, much] of [[L_AT, mage, [170, 20, 235], .5], [R_AT, knight, [255, 30, 50], .14]]) {
        // from the first measured moment on the outlines carry the way themselves; before, they are only shifted
        const p = Math.max(o, FIRST), [X, Y] = where(at, o), [X0, Y0] = where(at, p), s = sheet.getContext('2d'); s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, 1920, 1080); s.translate(X - X0, Y - Y0); who(s, p, sword);
        x.save(); x.shadowColor = rgb(glow, much); x.shadowBlur = 44 * W / 1920; x.drawImage(sheet, 0, 0); x.restore();
      }
      const v = victim(x, o, heat);
      // name tag over the head
      const a = o < .43 ? 0 : 1 - seg(o, 1.02, 1.6, 'linear') ** 1.15; if (a > 0) {
        const n = [...this.text.name].length ? textWidth(this.text.name) : 1, s = Math.min(8.35 * v.k / 1.067, 640 / n), Y = curve(o, [.43, 40, .467, 93, .63, 204, .83, 282, .93, 308, 1.03, 330, 1.23, 355, 1.433, 370, 1.63, 385]);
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
