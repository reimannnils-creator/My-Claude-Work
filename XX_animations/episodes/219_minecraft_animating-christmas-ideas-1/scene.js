const E = TL.events;

const GY = 1254;
const draw = ideasShow({
  intro: 'a0', outro: 'z0', followLabel: 'FOLLOW + COMMENT!',
  title: [['ANIMATING', 9, '#ffffff'], ['YOUR CHRISTMAS', 6, '#ff4d4d'], ['MINECRAFT', 9, '#ffffff'], ['IDEAS', 12, '#2fa845']],
  outroLines: [['DROP YOUR', 9, '#111111'], ['IDEAS!', 16, '#d62828'], ['NEXT: MORE!', 7, '#2fa845']],
  capsText: { a0: 'Animating your Christmas Minecraft ideas!', x1: 'Snow golems should wear Santa hats.', x2: 'Creepers should explode into presents.', x3: 'Cookies should heal you.', x4: 'Reindeer should be pigs.', x5: 'Christmas trees should drop presents when you shake them.', z0: 'Drop your Christmas ideas in the comments. We animate them next!' },
  ideas: [
    { cue: 'x1', name: '@xx_animations', text: 'Snow golems should wear Santa hats', bg: '#eaf6ff', gag: (u, t, K) => {
      const gx = 760, wob = u > 1.3 ? Math.sin((u - 1.3) * 12) * 8 * Math.exp(-(u - 1.3) * 1.5) : 0;
      ctx.save(); ctx.translate(gx + wob, 0);
      K.px(-90, 1180, 180, 172, '#fff'); K.px(-65, 1050, 130, 130, '#f4f4f4'); K.px(-55, 940, 110, 110, '#ff9a1f');
      K.px(-35, 975, 22, 22, '#111'); K.px(13, 975, 22, 22, '#111'); K.px(-30, 1015, 60, 12, '#111'); K.px(-30, 1035, 12, 12, '#111');
      K.px(-100, 1090, 40, 12, '#6b4423'); K.px(60, 1090, 40, 12, '#6b4423');
      const hy = u < .8 ? -200 : u < 1.2 ? lerp(-200, 870, ease.in((u - .8) / .4)) : 870 + Math.sin((u - 1.2) * 14) * 6 * Math.exp(-(u - 1.2) * 4);
      ctx.fillStyle = '#d62828'; ctx.beginPath(); ctx.moveTo(-60, hy + 70); ctx.lineTo(60, hy + 70); ctx.lineTo(10, hy - 40); ctx.closePath(); ctx.fill();
      K.px(-70, hy + 62, 140, 26, '#fff'); K.circle(12, hy - 44, 18, '#fff');
      ctx.restore(); K.shadow(gx, 1352, 130);
      K.shadow(330); K.stick({ x: 330, y: GY, pose: { armF: u > 1.3 ? [150, 0] : [40, 30] }, face: u > 1.3 ? { eyes: 'happy', mouth: 'big' } : { eyes: 'wide', mouth: 'smile' } });
      if (u > 1.5) mcText('HO HO HO!', 540, 760, { k: 9, color: '#d62828', outline: true, alpha: Math.min(1, K.pop(u, 1.5)) });
    } },
    { cue: 'x2', name: '@xx_animations', text: 'Creepers should explode into presents', bg: '#f4fff2', gag: (u, t, K) => {
      const ex = 1.55, boom = u >= ex, cx = 700 - Math.min(u, ex) * 40;
      if (!boom) { const fl = u > .9 && Math.floor(u * 10) % 2 === 0; ctx.save(); ctx.translate(cx, 1190); const sc = 1 + (u > .9 ? (u - .9) * .35 : 0); ctx.scale(sc, sc); K.creeper(0, 0, 190); if (fl) { ctx.globalAlpha = .55; K.px(-95, -95, 190, 190, '#fff'); } ctx.restore(); K.shadow(cx, 1352, 110); }
      else { const a = u - ex; if (a < .12) { ctx.fillStyle = 'rgba(255,255,255,' + (1 - a / .12) + ')'; ctx.fillRect(0, 0, W, H); }
        const cols = ['#d62828', '#2a4fd8', '#fcbf49', '#2fa845', '#7c4dff', '#ff6a3d', '#ec407a', '#26a69a'];
        for (let i = 0; i < 8; i++) { const ang = -Math.PI * (.15 + .7 * i / 7), v = 520 + (i % 3) * 140, x = cx + Math.cos(ang) * v * a, y = 1190 + Math.sin(ang) * v * a + 900 * a * a; K.gift(Math.min(x, 1000), Math.min(y, 1300), 90, cols[i], '#ffd60a', a * 4 + i); } }
      K.shadow(330); K.stick({ x: 330, y: GY, pose: boom ? { armF: [150, 0], armB: [-150, 0] } : { armF: [100, 70], armB: [-60, 70] }, face: boom ? { eyes: 'happy', mouth: 'big' } : { eyes: 'wide', mouth: 'o' } });
    } },
    { cue: 'x3', name: '@xx_animations', text: 'Cookies should heal you', bg: '#fff8ee', gag: (u, t, K) => {
      const eaten = u > 1.1, n = eaten ? Math.min(10, 3 + Math.floor((u - 1.3) / .11)) : 3;
      for (let i = 0; i < 10; i++) K.heart(540 - 5 * 74 + 8 + i * 74, 640, 9, i < n ? 1 : 0);
      if (!eaten) K.item('cookie', 540, lerp(900, 1060, prog(u, 0, 1.1)) + Math.sin(u * 8) * 8, 200, .2 * Math.sin(u * 5));
      else if (u < 1.35) K.item('cookie', 540, 1060, 200 * (1 - (u - 1.1) / .25), 0);
      if (eaten) sparkles(540, 900, u, 3, 8, 200, '#ff7070');
      K.shadow(540); K.stick({ y: GY, pose: eaten ? { armF: [150, 0], armB: [-30, 20] } : { armF: [90, 60] }, face: eaten ? { eyes: 'happy', mouth: 'big' } : { eyes: 'wide', mouth: 'open' } });
      if (eaten && n === 10) mcText('FULL HEALTH!', 540, 740, { k: 8, color: '#d41f1f', outline: true });
    } },
    { cue: 'x4', name: '@xx_animations', text: 'Reindeer should be pigs', bg: '#0e1a3a', floorCol: '#e8f2ff', gag: (u, t, K) => {
      for (let i = 0; i < 40; i++) { const x = (i * 97 + u * 60) % 1100, y = ((i * 211 + u * 260) % 1500) + 380; ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(x, y, 8, 8); }
      const sx = lerp(-300, 1500, prog(u, 0, 2.4)), sy = 980 + Math.sin(u * 5) * 30;
      K.pig(sx + 360, sy + 30, 130, 1, true); K.pig(sx + 190, sy + 30, 130, 1, true);
      K.px(sx - 90, sy - 20, 240, 60, '#d62828'); K.px(sx - 110, sy - 50, 70, 50, '#b01f1f'); K.px(sx - 100, sy + 40, 270, 10, '#444');
      ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(sx + 150, sy); ctx.lineTo(sx + 190, sy + 20); ctx.stroke();
      K.stick({ x: sx + 20, y: sy - 240, s: 1.4, pose: { armF: [90, 10], armB: [-20, 20] }, face: { eyes: 'happy', mouth: 'big' } });
      mcText('HO HO HOG!', 540, 1500, { k: 9, color: '#ffe14d', outline: true, alpha: u > 1.4 ? 1 : 0 });
    } },
    { cue: 'x5', name: '@xx_animations', text: 'Christmas trees should drop presents when you shake them', bg: '#f1fff2', gag: (u, t, K) => {
      const shake = u > .3 && u < 2.4 ? Math.sin(u * 30) * 14 : 0, tx = 720;
      K.shadow(tx, 1352, 180);
      ctx.save(); ctx.translate(shake, 0); K.tree(tx, 1352, 520); ctx.restore();
      const cols = ['#d62828', '#2a4fd8', '#fcbf49', '#7c4dff', '#ec407a', '#26a69a'];
      for (let i = 0; i < 6; i++) { const t0 = 1.0 + i * .22; if (u < t0) continue; const a = u - t0, y = Math.min(1310, 760 + 900 * a * a + 0), x = tx - 170 + i * 70; K.gift(x, y, 80, cols[i], '#ffd60a', a < .6 ? a * 3 : 0); }
      K.stick({ x: 380, y: GY, pose: u < 2.4 ? { armF: [70 + Math.sin(u * 30) * 25, 0], armB: [-70 - Math.sin(u * 30) * 25, 0] } : { armF: [150, 0], armB: [-150, 0] }, face: u < 2.4 ? { eyes: 'dot', mouth: 'flat' } : { eyes: 'happy', mouth: 'big' } });
    } },
  ],
});
