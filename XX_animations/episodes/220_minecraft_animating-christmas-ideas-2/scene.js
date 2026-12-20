const E = TL.events;

const GY = 1254;
const draw = ideasShow({
  intro: 'a0', outro: 'z0', followLabel: 'FOLLOW + COMMENT!',
  title: [['ANIMATING', 9, '#ffffff'], ['YOUR CHRISTMAS', 6, '#ff4d4d'], ['MINECRAFT IDEAS', 7, '#ffffff'], ['PART 2', 12, '#2fa845']],
  outroLines: [['YOUR IDEA', 9, '#111111'], ['NEXT?', 16, '#d62828'], ['COMMENT IT!', 7, '#2fa845']],
  capsText: { a0: 'Animating your Christmas Minecraft ideas, part two!', y1: 'Frost Walker should turn lava into candy canes.', y2: 'Santa Steve should climb down chimneys.', y3: 'Hot chocolate should give Speed Two.', y4: 'You should be able to make snow angels.', y5: 'Endermen should steal your presents.', z0: 'Want to see your idea? Drop it in the comments!' },
  ideas: [
    { cue: 'y1', name: '@xx_animations', text: 'Frost Walker should turn lava into candy canes', bg: '#fff2e8', floor: false, gag: (u, t, K) => {
      const sx = lerp(120, 960, prog(u, .2, 2.8));
      const g = ctx.createLinearGradient(0, 1352, 0, 1600); g.addColorStop(0, '#ff9a1f'); g.addColorStop(1, '#d62828'); ctx.fillStyle = g; ctx.fillRect(0, 1352, W, 250);
      for (let i = 0; i < 12; i++) K.px((i * 160 + u * 40) % 1100, 1380 + (i % 3) * 50, 90, 14, 'rgba(255,230,120,.7)');
      for (let x = 60; x < sx; x += 90) { K.px(x - 40, 1352, 80, 46, ((x / 90) | 0) % 2 ? '#fff' : '#d62828'); K.px(x - 40, 1352, 80, 8, 'rgba(0,0,0,.18)'); }
      K.px(0, 1330, W, 22, '#cfd8e6'); K.px(0, 1300, 0, 0, '#000');
      K.stick({ x: sx, y: GY - 20 + Math.abs(Math.sin(u * 9)) * -14, pose: { armF: [90 + Math.sin(u * 9) * 40, 10], armB: [-20 - Math.sin(u * 9) * 40, 10], legF: [Math.sin(u * 9) * 28, 0], legB: [-Math.sin(u * 9) * 28, 0] }, face: { eyes: 'happy', mouth: 'big' } });
      mcText('NO BURN!', 540, 760, { k: 11, color: '#2fa845', outline: true, alpha: u > 1.4 ? 1 : 0 });
    } },
    { cue: 'y2', name: '@xx_animations', text: 'Santa Steve should climb down chimneys', bg: '#12203f', floorCol: '#cfe3ff', gag: (u, t, K) => {
      for (let i = 0; i < 30; i++) { const x = (i * 131 + u * 50) % 1100, y = ((i * 197 + u * 240) % 1500) + 350; ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(x, y, 8, 8); }
      const sink = ease.out(prog(u, .2, 1.1)), sy = lerp(700, 1060, sink), flail = u > 1.1 ? Math.sin(u * 16) * 35 : 0;
      K.stick({ x: 540, y: sy, s: 1.7, pose: { armF: [150 + flail, 0], armB: [-150 - flail, 0], legF: [flail, 0], legB: [-flail, 0] }, face: u < 1.1 ? { eyes: 'happy', mouth: 'big' } : { eyes: 'wide', mouth: 'o' } });
      for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) K.px(400 + c * 70 + (r % 2) * 35 - 35 + (c === 0 && r % 2 ? 35 : 0), 1130 + r * 40, 66, 36, r % 2 ? '#8d2f2a' : '#a63a34');
      K.px(380, 1110, 320, 30, '#5b1d1a'); K.px(380, 1130, 20, 222, '#a63a34'); K.px(680, 1130, 20, 222, '#a63a34');
      K.px(400, 1140, 280, 212, '#a63a34'); for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) K.px(400 + c * 70 + (r % 2) * 35, 1146 + r * 34, 64, 30, r % 2 ? '#8d2f2a' : '#b5443d');
      if (u > 1.4) K.bubble(540, 760, 'HO HO NO!', 9, Math.min(1, K.pop(u, 1.4, .2)));
      if (u > 2.0) K.gift(860, 1320 - Math.abs(Math.sin((u - 2) * 8)) * 60 * Math.exp(-(u - 2) * 2), 100, '#d62828', '#ffd60a');
    } },
    { cue: 'y3', name: '@xx_animations', text: 'Hot chocolate should give Speed Two', bg: '#fff4ea', gag: (u, t, K) => {
      const drink = u > 1.0, run = u > 1.4, x = run ? 540 + Math.sin(u * 13) * 330 : 540;
      if (!drink) { K.px(450, 900, 160, 150, '#6b3b1d'); K.px(450, 900, 160, 30, '#c58a58'); ctx.strokeStyle = '#6b3b1d'; ctx.lineWidth = 16; ctx.beginPath(); ctx.arc(625, 975, 40, -1.2, 1.2); ctx.stroke();
        for (let i = 0; i < 3; i++) { ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(480 + i * 50, 880); ctx.quadraticCurveTo(500 + i * 50 + Math.sin(u * 6 + i) * 18, 830, 480 + i * 50, 780); ctx.stroke(); } }
      if (run) for (let i = 0; i < 14; i++) K.px(((i * 173 - u * 1400) % 1300 + 1300) % 1300 - 100, 700 + i * 45, 220, 8, 'rgba(60,180,255,.55)');
      K.shadow(x); K.stick({ x, y: GY, pose: run ? { lean: 20, armF: [-40, 0], armB: [-120, 0], legF: [Math.sin(u * 30) * 40, 0], legB: [-Math.sin(u * 30) * 40, 0] } : { armF: drink ? [150, 0] : [90, 40] }, dir: run && Math.cos(u * 13) < 0 ? -1 : 1, face: run ? { eyes: 'wide', mouth: 'big' } : { eyes: 'happy', mouth: 'big' } });
      if (run) mcText('SPEED II', 540, 680, { k: 14, color: '#2a9dff', outline: true, alpha: Math.min(1, K.pop(u, 1.4)) });
    } },
    { cue: 'y4', name: '@xx_animations', text: 'You should be able to make snow angels', bg: '#e9f5ff', floorCol: '#ffffff', gag: (u, t, K) => {
      K.px(0, 1330, W, 24, '#dfeeff');
      const lie = u > .3 && u < 2.2, sw = Math.sin(u * 10);
      if (u >= 2.2) { ctx.fillStyle = '#cfe3f6'; ctx.beginPath(); ctx.ellipse(540, 1400, 36, 90, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(540, 1290, 34, 0, 7); ctx.fill();
        for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(540, 1360); ctx.quadraticCurveTo(540 + sgn * 160, 1330, 540 + sgn * 220, 1450); ctx.quadraticCurveTo(540 + sgn * 120, 1410, 540, 1430); ctx.fill(); ctx.beginPath(); ctx.moveTo(540, 1440); ctx.lineTo(540 + sgn * 120, 1560); ctx.lineTo(540 + sgn * 40, 1560); ctx.fill(); } }
      if (lie) { ctx.save(); ctx.translate(540, 1340); ctx.rotate(Math.PI / 2); K.stick({ x: 0, y: 0, s: 1.3, pose: { armF: [90 + sw * 70, 0], armB: [-90 - sw * 70, 0], legF: [sw * 30, 0], legB: [-sw * 30, 0] }, face: { eyes: 'happy', mouth: 'big' } }); ctx.restore(); }
      else { K.shadow(540); K.stick({ y: GY, pose: u >= 2.2 ? { armF: [150, 0], armB: [-150, 0] } : { armF: [40, 30] }, x: u >= 2.2 ? 330 : 540, face: { eyes: 'happy', mouth: 'big' } }); }
      if (u > 2.4) mcText('ANGEL!', 760, 1180, { k: 10, color: '#2a9dff', outline: true, alpha: Math.min(1, K.pop(u, 2.4)) });
    } },
    { cue: 'y5', name: '@xx_animations', text: 'Endermen should steal your presents', bg: '#1a1630', floorCol: '#2b2547', gag: (u, t, K) => {
      const gone = u > 1.7, ex = gone ? 800 : lerp(1180, 800, ease.out(prog(u, .1, 1.1)));
      K.gift(840, 1310, 90, '#d62828', '#ffd60a');
      if (!gone) { ctx.save(); ctx.translate(ex, 0); K.px(-30, 1090, 60, 100, '#111'); K.px(-30, 1190, 24, 162, '#111'); K.px(6, 1190, 24, 162, '#111'); K.px(-70, 1090, 40, 200, '#111'); K.px(30, 1090, 40, 200, '#111'); K.px(-34, 1010, 68, 80, '#111'); K.px(-24, 1040, 18, 10, '#d17bff'); K.px(6, 1040, 18, 10, '#d17bff'); K.gift(0, 1290, 80, '#d62828', '#ffd60a'); ctx.restore(); }
      else { const a = u - 1.7; for (let i = 0; i < 24; i++) { const x = 800 + Math.sin(i * 5.3) * 60 * (1 + a), y = 1200 - ((i * 37 + a * 300) % 260); ctx.fillStyle = 'rgba(209,123,255,' + Math.max(0, 1 - a) + ')'; ctx.fillRect(x, y, 10, 10); } }
      K.shadow(380); K.stick({ x: 380, y: GY, pose: gone ? { armF: [30, 30], armB: [-30, 30] } : { armF: [100, 10], armB: [-20, 20] }, face: gone ? { eyes: 'dot', mouth: 'frown' } : { eyes: 'wide', mouth: 'o' } });
      if (gone) mcText('MY PRESENT!', 540, 760, { k: 10, color: '#ff6a6a', outline: true, alpha: Math.min(1, K.pop(u, 1.9)) });
    } },
  ],
});
