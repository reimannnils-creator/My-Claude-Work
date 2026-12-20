const E = TL.events;

const GY = 1254;
const draw = ideasShow({
  intro: 'a0', outro: 'z0', followLabel: 'FOLLOW + COMMENT!',
  title: [['ANIMATING', 9, '#ffffff'], ['YOUR', 7, '#ffe14d'], ['MINECRAFT', 9, '#ffffff'], ['IDEAS', 12, '#ff6a3d']],
  outroLines: [['DROP YOUR', 9, '#111111'], ['IDEAS!', 16, '#ff6a3d'], ['NEXT: CHRISTMAS', 6, '#2fa845']],
  capsText: { a0: 'Animating your Minecraft ideas!', i1: 'Diamond or lapis?', i2: 'L for lapis!', i3: 'Team la peace!', i4: 'A, B, C, D, E, F, G, H, I, J, K. Which letter?', i5: 'Me! Me! Meeeee!', z0: 'Drop your ideas in the comments. Next up: the Christmas edition!' },
  ideas: [
    { cue: 'i1', name: '@Airbus67', text: 'Diamond or lapis', bg: '#ffffff', gag: (u, t, K) => {
      const a = Math.sin(u * 5) * 24, big = u > 2.2;
      const d = u < 1.2 ? [300, 900 + a] : u < 2.2 ? [780, 900 - a] : [380, 860], l = u < 1.2 ? [780, 900 - a] : u < 2.2 ? [300, 900 + a] : [700, 860];
      K.item('diamond', d[0], d[1], big ? 190 : 130, .15 * Math.sin(u * 4)); K.item('lapis', l[0], l[1], big ? 190 : 130, -.15 * Math.sin(u * 4));
      K.shadow(540); K.stick({ y: GY, pose: { armF: [100, 10], armB: [-100, -10] }, face: u < 2.2 ? { eyes: 'wide', mouth: 'o', look: Math.sin(u * 5) * 8 } : { eyes: 'happy', mouth: 'big' } });
      if (big) mcText('BOTH!', 540, 1060, { k: 14, color: '#2e6bff', outline: true, alpha: Math.min(1, K.pop(u, 2.2)) });
    } },
    { cue: 'i2', name: '@SAM-x3j6u', text: 'L for lapis', bg: '#f3f6ff', gag: (u, t, K) => {
      const f = prog(u, .5, .9), hit = u > .9, ly = hit ? 880 - Math.abs(Math.sin((u - .9) * 9)) * 90 * Math.exp(-(u - .9) * 2.2) : lerp(-250, 880, ease.in(f));
      for (let k = 0; k < 8; k++) K.item('lapis', 90 + k * 125, ((u * 420 + k * 230) % 1000) + 440, 70, u * 2 + k, .8);
      K.shadow(540); K.stick({ y: GY + (hit ? 22 : 0), pose: { armF: hit ? [20, 20] : [150, 20], armB: hit ? [-20, 20] : [-150, -20] }, face: hit ? { eyes: 'x', mouth: 'frown' } : { eyes: 'wide', mouth: 'o' } });
      mcText('L', 540, ly, { k: 30, color: '#2a4fd8', outline: true });
    } },
    { cue: 'i3', name: '@Yooreekuh', text: 'Team la peace', bg: '#f2fff4', gag: (u, t, K) => {
      K.item('lapis', 540, 760 + Math.sin(u * 5) * 20, 230, Math.sin(u * 3) * .2);
      sparkles(540, 760, u, 4, 10, 220, '#ffe14d');
      K.shadow(540); K.stick({ y: GY, pose: { armF: [160, 0], armB: [-160, 0] }, face: { eyes: 'happy', mouth: 'big' } });
      mcText('PEACE', 540, 1030, { k: 14, color: '#2fa845', outline: true, alpha: Math.min(1, K.pop(u, .5)) });
      mcText('TEAM LAPIS', 540, 1130, { k: 8, color: '#2a4fd8', outline: true, alpha: Math.min(1, K.pop(u, 1.0)) });
    } },
    { cue: 'i4', name: '@alexsallaway', text: 'Abcdefgihjklnopqrstuvwxyz (which letter?)', bg: '#fffdf2', gag: (u, t, K) => {
      const cols = ['#d62828', '#f77f00', '#fcbf49', '#2fa845', '#2a4fd8', '#7c4dff'];
      for (let i = 0; i < 26; i++) {
        const t0 = .2 + i * .1, r = Math.floor(i / 9), c = i % 9, x = 540 + (c - 4) * 108, y = 560 + r * 112, s = K.pop(u, t0, .25);
        if (u < t0) continue; ctx.save(); ctx.translate(x, y + (u > 3 ? Math.sin(u * 14 + i) * 6 : 0)); ctx.scale(s, s);
        K.px(-44, -44, 88, 88, cols[i % 6]); mcText(String.fromCharCode(65 + i), 0, 0, { k: 8, color: '#fff', outline: true }); ctx.restore();
      }
      K.shadow(540); K.stick({ y: GY, pose: u > 3.1 ? { armF: [60, 80], armB: [-60, -80] } : { armF: [40, 30] }, face: u > 3.1 ? { eyes: 'flat', mouth: 'flat' } : { eyes: 'wide', mouth: 'o', look: Math.sin(u * 6) * 8 } });
    } },
    { cue: 'i5', name: '@OrangeDolphin1', text: 'Meeeee', bg: '#fff6fb', gag: (u, t, K) => {
      [['ME!', 300, 760, .2], ['ME!', 780, 700, .6], ['ME!!', 540, 560 + 160, 1.0], ['MEEE!', 300, 1000, 1.4], ['ME!', 800, 960, 1.7]].forEach(([s, x, y, t0]) => { if (u >= t0) K.bubble(x, y + Math.sin(u * 6 + x) * 8, s, 8, Math.min(1, K.pop(u, t0, .2))); });
      K.shadow(540); K.stick({ y: GY, pose: { armF: [140 + Math.sin(u * 14) * 25, 10], armB: [-30, 20] }, face: { eyes: 'happy', mouth: 'big' } });
    } },
  ],
});
