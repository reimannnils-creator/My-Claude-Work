// Kapitelanfänge (lv_c1l1 … lv_c8l1, je ca. 14–18 s) und Kapitelenden (out_c1l6 … out_c7l6, je ca. 11–14 s).
// Anfang: Ankunft, Stimmung, Stimme aus Lichtwacht, Ziel – direkt im Level, mit dem echten Spieler.
// Ende: Sieg, der Prismasplitter des Landes schwebt zum Helden, Ausblick auf das nächste Land.
// Test: window.__game.CUTSCENE.play('lv_c3l1', { force: true })  (nach  GAME.startLevel(LEVEL_BY_ID.c3l1)) bzw. out_c3l6.

const CUT_CHAPTER_STORY = [
  { // 1 Grünwacht-Auen
    voice: 'Älteste Ida', shard: 'Auensplitter', col: [0.55, 1, 0.4],
    arrive: 'Die Grünwacht-Auen – hier fiel der erste Splitter. Das Gras ist noch grün, doch die Hecken flüstern schon.',
    line: 'Ein Weg nach dem anderen. Der Anfang ist immer der leichteste.',
    brief: 'Geh nicht allein zu weit, Kind. Das Licht von Lichtwacht reicht nur bis zum Fluss.',
    mood: { sat: 1.08, vignette: 0.9 }, sfx: 'wind', style: 'crane',
    out: 'Der Auensplitter leuchtet im Frühlingsgrün. Doch die Karte zeigt Nebel – im Nebelforst irren selbst die Lichter umher.',
  },
  { // 2 Nebelforst
    voice: 'Wenna', shard: 'Nebelsplitter', col: [0.72, 0.5, 1],
    arrive: 'Nebelforst. Das Licht verirrt sich zwischen den Stämmen, und jeder Pfad sieht aus wie der Weg zurück.',
    line: 'Ich folge keinem Irrlicht. Nur dem Kompass – und meinem Dickkopf.',
    brief: 'Auf meiner Karte sind die Wege hier mit Fragezeichen markiert. Das sind keine guten Zeichen.',
    mood: { sat: 0.92, vignette: 1.1 }, sfx: 'wind', style: 'push',
    out: 'Der Nebelsplitter pulsiert violett. Weiter südlich flimmert die Luft – die Glutschlucht wartet, und dort brennt die Sonne selbst.',
  },
  { // 3 Glutschlucht
    voice: 'Mara', shard: 'Glutsplitter', col: [1, 0.62, 0.25],
    arrive: 'Glutschlucht. Staub, Hitze und uralte Knochen. Wo die Sonne so brennt, gedeiht nur eines: Verderbnis.',
    line: 'Wasser, Schatten, ein dicker Hut. Mehr brauche ich nicht. Na gut – auch Mut.',
    brief: 'Nimm genug Tränke mit! In der Schlucht verlangen sie für ein Glas Wasser mehr als ich für ein Schwert.',
    mood: { sat: 1.12, vignette: 0.95 }, sfx: 'wind', style: 'orbit',
    out: 'Der Glutsplitter glüht wie ein Stück Abendsonne. Im Norden glitzert es weiß: der Frostgipfel, wo der Atem gefriert.',
  },
  { // 4 Frostgipfel
    voice: 'Hilde', shard: 'Frostsplitter', col: [0.6, 0.9, 1],
    arrive: 'Frostgipfel. Der Wind schneidet wie ein Messer, und der Schnee verschluckt jeden Schritt.',
    line: 'Kalt? Ach was. Mein Hammer wärmt mich schon, wenn ich nur an ihn denke.',
    brief: 'Ich habe dir Fäustlinge eingepackt. Unter dem Verbandszeug. Sag keinem etwas davon.',
    mood: { sat: 0.86, vignette: 0.95 }, sfx: 'wind', style: 'crane',
    out: 'Der Frostsplitter klirrt leise wie Eis im Glas. Weiter unten, im Moor, beginnt der Boden zu flüstern.',
  },
  { // 5 Moorgrund
    voice: 'Oswin', shard: 'Moorsplitter', col: [0.7, 0.95, 0.3],
    arrive: 'Moorgrund. Der Boden gibt nach, das Wasser spiegelt Dinge, die nicht da sind, und die Pilze glühen viel zu hell.',
    line: 'Nur auf festen Boden treten. Und nicht auf alles hören, was flüstert.',
    brief: 'In meinen alten Büchern steht: Das Moor vergisst nichts. Besonders keine Fußspuren.',
    mood: { sat: 0.95, vignette: 1.15 }, sfx: 'wind', style: 'push',
    out: 'Der Moorsplitter schimmert wie Glühwürmchen im Dunst. Tief unter der Erde beginnen Steine zu singen – die Kristallhöhlen rufen.',
  },
  { // 6 Kristallhöhlen
    voice: 'Wenna', shard: 'Kristallsplitter', col: [0.4, 0.72, 1],
    arrive: 'Kristallhöhlen. Jeder Stein hier singt, und jeder Schritt hallt zurück – etwas später, als er sollte.',
    line: 'Leise auftreten. Wer hier laut ist, weckt mehr als nur das Echo.',
    brief: 'Bergleute erzählen, dass die Wände Namen flüstern. Meinen kennen sie schon. Das gefällt mir nicht.',
    mood: { sat: 1.1, vignette: 1.05 }, sfx: 'chime', style: 'orbit',
    out: 'Der Kristallsplitter singt einen klaren, hohen Ton. Hinter den Höhlen öffnet sich ein Riss – die Prismawelt, bunt und fremd.',
  },
  { // 7 Prismawelt
    voice: 'Oswin', shard: 'Prismasplitter', col: [1, 0.5, 0.92],
    arrive: 'Prismawelt. Inseln schweben im Nichts, Wiesen singen, und jede Farbe klingt ein bisschen anders.',
    line: 'So muss das Land hinter dem Regenbogen aussehen. Nur mit mehr Zähnen.',
    brief: 'Nicht blinzeln! In dieser Welt zählt jeder Schritt doppelt – und die Brücken ändern ihre Meinung.',
    mood: { sat: 1.25, vignette: 0.85 }, sfx: 'sparkle', style: 'crane',
    out: 'Der siebte Splitter ist dein. Am Horizont steigt Rauch aus der Aschenzitadelle – dort wartet Morvaine mit dem Herz des Prismas.',
  },
  { // 8 Aschenzitadelle
    voice: 'Älteste Ida', shard: '', col: [1, 0.35, 0.8],
    arrive: 'Aschenzitadelle. Kein Vogel singt, kein Halm wächst. Hier brennt nur das Licht, das Morvaine gestohlen hat.',
    line: 'Sieben Splitter, ein Herz. Ich bringe es nach Hause.',
    brief: 'Wir halten das Leuchtfeuer für dich bereit. Komm gesund zurück, mein Kind.',
    mood: { sat: 0.88, vignette: 1.3 }, sfx: 'dark', style: 'push',
  },
];

// Zielsätze je Auftragsart (Run.objDef.name liefert den Titel)
function cutGoalLine(run) {
  const o = run && run.objDef && run.objDef.name ? run.objDef.name : '';
  return o ? 'Ziel: ' + o : '';
}

// ---- Kapitelanfang ----
function cutChapterStart(n) {
  return async (C, p) => {
    const run = G.run, pl = G.player;
    if (!run || !run.L || !pl) return;
    const D = CUT_CHAPTER_STORY[n - 1], spec = run.spec || {}, ch = CHAPTERS[n - 1];
    const ROM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
    const end = run.endRoom();
    // Held blickt zum Ziel; Richtungsvektoren (vorne / rechts)
    const gx = end.x - pl.x, gz = end.z - pl.z, gl = Math.hypot(gx, gz) || 1;
    pl.yaw = Math.atan2(gx, gz);
    const fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw), rx = fz, rz = -fx;
    const px = pl.x, py = pl.y, pz = pl.z;
    const S = (x, y, z, cl = 1.3) => C.safe([x, y, z], cl);
    C.letterbox(true); C.handheld(0.04); C.sfx(D.sfx, 0.4, 6);
    C.intensity(0.15);
    await C.black(1, 0.01);
    C.cam(S(px + rx * 1.1 + fx * 2.6, py + 0.35, pz + rz * 1.1 + fz * 2.6, 0.3), [px, py + 1.0, pz], 54);
    C.go(C.black(0, 1.4));
    C.go(C.post({ sat: (C.saved.post.sat || 1) * D.mood.sat, vignette: (C.saved.post.vignette || 0.5) * D.mood.vignette }, 2));
    // 1) Ankunft: Kamera steigt vom Boden über den Helden und zeigt das Land
    C.at(0.6, () => C.titleShow(`Kapitel ${n} · ${ch.name}`, ch.sub, '', { variant: 'level', emblem: ROM[n - 1] }));
    C.at(3.6, () => C.titleHide());
    C.at(3.9, () => C.caption(D.arrive, 3.3));
    if (D.style === 'crane') {
      await C.path([S(px + rx * 1.1 + fx * 2.6, py + 0.35, pz + rz * 1.1 + fz * 2.6, 0.3), S(px + rx * 2.4 - fx * 1.2, py + 1.6, pz + rz * 2.4 - fz * 1.2), S(px - fx * 3.4 + rx * 0.8, py + 3.4, pz - fz * 3.4 + rz * 0.8)],
        [[px, py + 1.0, pz], [px + fx * 4, py + 1.5, pz + fz * 4], [px + fx * 12, py + 2.4, pz + fz * 12]], 7.2, { ease: 'sine', fov: [54, 50, 48] });
    } else if (D.style === 'orbit') {
      const a0 = Math.atan2(rx * 1.6 + fx * 2.2, rz * 1.6 + fz * 2.2);
      await C.orbit([px, py, pz], [3.2, 4.4], [0.9, 2.0], a0, a0 - 1.25, 7.2, { lookY: 1.1, fov: [46, 50], ease: 'sine' });
    } else { // push: langsames Heranfahren von hinten, Blick nach vorn
      C.cam(S(px - fx * 6.5 + rx * 0.5, py + 2.6, pz - fz * 6.5 + rz * 0.5), [px + fx * 3, py + 1.4, pz + fz * 3], 56);
      await C.move(S(px - fx * 3.2 + rx * 0.9, py + 1.5, pz - fz * 3.2 + rz * 0.9), [px + fx * 5, py + 1.7, pz + fz * 5], 7.2, { fov: 44, ease: 'sine' });
    }
    C.titleHide();
    // 2) Stimme aus Lichtwacht – Nahaufnahme des Helden von vorn
    C.cam(S(px + fx * 3.2 - rx * 1.1, py + 1.5, pz + fz * 3.2 - rz * 1.1), [px, py + 1.45, pz], 38);
    C.go(C.move(S(px + fx * 2.7 - rx * 0.8, py + 1.55, pz + fz * 2.7 - rz * 0.8), [px, py + 1.5, pz], 6, { fov: 34, ease: 'sine' }));
    await C.say(D.voice, D.brief, 3.2, { pause: 0 });
    await C.say('{name}', D.line, 2.4, { pause: 0 });
    // 3) Ziel einblenden, Rückfahrt hinter den Helden
    const goal = cutGoalLine(run) || (spec.name ? 'Ort: ' + spec.name : '');
    if (goal) C.titleShow(spec.name || '', goal, spec.desc || '', { variant: 'place' });
    C.sfx('chime', 0.35);
    await C.move(S(px - fx * 6.5, py + 3.2, pz - fz * 6.5), [px + fx * 3, py + 1.3, pz + fz * 3], 1.6, { fov: 56, ease: 'inOut' });
    C.titleHide();
    C.handheld(0);
    G.camCtl.yaw = pl.yaw + Math.PI; G.camCtl.pitch = 0.42;
    C.letterbox(false);
    await C.wait(0.2);
  };
}
for (let n = 1; n <= 8; n++) CUTSCENE.reg('lv_c' + n + 'l1', cutChapterStart(n), { restoreSong: false });

// ---- Kapitelende ----
function cutChapterEnd(n) {
  return async (C, p) => {
    const run = G.run, pl = G.player;
    if (!run || !pl) return;
    const D = CUT_CHAPTER_STORY[n - 1], ch = CHAPTERS[n - 1];
    const px = pl.x, py = pl.y, pz = pl.z, yaw = pl.yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz, rz = -fx;
    const S = (x, y, z, cl = 1.3) => C.safe([x, y, z], cl);
    C.letterbox(true); C.handheld(0.05);
    await C.wait(0.5);
    // 1) Sieg: Zeitlupe, Kamera umkreist den jubelnden Helden von unten
    C.slowmo(0.4); C.go(C.slowmo(1, 2.2));
    C.sfx('chime', 0.6);
    const a0 = Math.atan2(fx * 1.4 + rx * 2.4, fz * 1.4 + rz * 2.4);
    C.cam(S(px + fx * 1.4 + rx * 2.4, py + 0.5, pz + fz * 1.4 + rz * 2.4, 0.3), [px, py + 1.2, pz], 46);
    // 2) Der Splitter erscheint hoch über dem Helden und sinkt herab
    const shard = C.prop('cut_splitter', { x: px + fx * 0.2, y: py + 6, z: pz + fz * 0.2, scale: 0.001, spin: 3, tint: D.col, em: 0.9, light: [D.col[0] * 1.4, D.col[1] * 1.4, D.col[2] * 1.4, 7, 0.3], trail: { col: D.col, size: 0.35, life: 0.6, rate: 1 } });
    C.go(shard.scaleTo(2.4, 1.2, 'outBack'));
    C.go(shard.glideTo(px + fx * 0.15, py + 2.3, pz + fz * 0.15, 4.2, 'inOut', 0.4));
    C.at(0.2, () => C.caption(D.shard ? `Der ${D.shard} – das Licht von ${ch.name}.` : 'Das Tor zum Herz des Prismas steht offen.', 5.2));
    C.at(1.2, () => FX.burst(px, py + 2, pz, 22, { speed: 3, life: 1.2, size: 0.25, col: D.col, grav: -0.6, drag: 1.4 }));
    await C.orbit([px, py, pz], [4.6, 4.2], [0.6, 1.2], a0, a0 - 1.0, 4.4, { lookY: 2.5, fov: [50, 46], ease: 'sine' });
    // 3) Splitter verschmilzt mit dem Helden
    C.flash(rgbCss(D.col), 0.6, 0.9); C.sfx('sparkle', 0.7); C.sfx('heal', 0.5); C.kick(0.15, 1.2);
    shard.hidden = true; shard.trail = null; shard.light = null;
    FX.burst(px, py + 2.1, pz, 40, { speed: 5, life: 1.2, size: 0.28, col: D.col, col2: [1, 1, 0.9], grav: 0, drag: 1.6 });
    FXK.sparkle && FXK.sparkle(px, py + 1.2, pz, D.col, 20);
    C.cam(S(px + fx * 2.6, py + 1.3, pz + fz * 2.6, 0.3), [px, py + 1.5, pz], 40);
    C.go(C.move(S(px + fx * 2.9, py + 1.9, pz + fz * 2.9), [px, py + 1.6, pz], 4, { fov: 46, ease: 'sine' }));
    // 4) Ausblick
    C.titleShow(D.shard ? `Splitter ${n} von 7` : 'Das Ende naht', D.shard || 'Morvaine', '', { variant: 'place' });
    C.caption(D.out, 6.4);
    await C.wait(2.2);
    C.titleHide();
    await C.wait(4.2);
    await C.wait(0.2);
    C.handheld(0);
    C.letterbox(false);
  };
}
for (let n = 1; n <= 7; n++) CUTSCENE.reg('out_c' + n + 'l6', cutChapterEnd(n), { restoreSong: false });
