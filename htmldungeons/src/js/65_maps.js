// Weltkarte und Levelkarte.

// ---------- Weltkarte ----------
UI.reg('worldmap', {
  build(el, data, inst) {
    const prof = G.profile;
    inst.sel = inst.sel || null; inst.threat = Math.min(prof.progress.threatMax, inst.threat || 1);
    el.innerHTML = `<div class="panel" style="width:min(1180px,96vw);height:min(760px,94vh);display:grid;grid-template-columns:1fr 340px;gap:14px">
      <div style="display:flex;flex-direction:column;min-height:0"><h2>Karte von Aldenmark</h2><div class="chapters scroll" style="flex:1;min-height:0;padding-right:6px"></div></div>
      <div class="det" style="display:flex;flex-direction:column;gap:8px"></div></div>`;
    const list = el.querySelector('.chapters');
    const doneN = Object.keys(prof.progress.done).length;
    for (const ch of CHAPTERS) {
      const unlocked = ch.n === 1 || prof.progress.done[`c${ch.n - 1}l6`];
      const box = document.createElement('div'); box.style.cssText = `margin-bottom:12px;padding:10px;border:2px solid #4c3d2c;border-radius:3px;background:linear-gradient(90deg,${rgbCss(BIOMES[ch.biome].env.horizon, 0.18)},#0000);opacity:${unlocked ? 1 : 0.45}`;
      box.innerHTML = `<div style="font-family:var(--fontH);font-size:20px;letter-spacing:1px">Kapitel ${ch.n}: ${ch.name} <span class="muted" style="font-family:var(--font);font-size:13px">– ${ch.sub}</span></div><div class="lv" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px"></div>`;
      const lv = box.querySelector('.lv');
      ch.levels.forEach((l, i) => {
        const spec = LEVEL_BY_ID[`c${ch.n}l${i + 1}`];
        const ok = levelUnlocked(prof, spec), done = prof.progress.done[spec.id];
        const b = document.createElement('button'); b.className = 'btn small'; b.style.cssText = 'width:150px;font-size:14px;text-align:left;padding:6px 8px;position:relative';
        b.innerHTML = `${spec.obj === 'boss' ? '☠ ' : ''}${spec.name}<br><span class="muted" style="font-family:var(--font);font-size:11px">${OBJECTIVES[spec.obj].name}</span>${done ? '<span style="position:absolute;right:6px;top:4px;color:#8f8">✔</span>' : ''}`;
        if (!ok) b.disabled = true;
        b.onclick = () => { inst.sel = spec; AUDIO.play('uiClick', 0.5); this.detail(el, inst); };
        lv.appendChild(b);
      });
      list.appendChild(box);
    }
    // Geheimorte + Riss
    const sec = document.createElement('div'); sec.style.cssText = 'margin-bottom:12px;padding:10px;border:2px dashed #7a5aa0;border-radius:3px';
    sec.innerHTML = `<div style="font-family:var(--fontH);font-size:20px">Geheime Orte & Splitterriss</div><div class="lv" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px"></div>`;
    for (const s of SECRET_LEVELS) { const spec = LEVEL_BY_ID[s.id], ok = levelUnlocked(prof, spec); const b = document.createElement('button'); b.className = 'btn small'; b.style.cssText = 'width:170px;font-size:14px'; b.textContent = ok ? s.name : '???'; b.disabled = !ok; b.onclick = () => { inst.sel = spec; this.detail(el, inst); }; sec.querySelector('.lv').appendChild(b); }
    const rb = document.createElement('button'); rb.className = 'btn small'; rb.style.cssText = 'width:220px;font-size:14px;background:linear-gradient(#6a3a8a,#3a1a5a)'; const depth = (prof.progress.riftMax || 0) + 1; rb.textContent = `Splitterriss – Tiefe ${depth}`; rb.disabled = !prof.progress.done.c1l6; rb.onclick = () => { inst.sel = riftSpec(depth); this.detail(el, inst); }; sec.querySelector('.lv').appendChild(rb);
    list.appendChild(sec);
    if (!inst.sel) { inst.sel = LEVELS.find((l) => !l.secret && levelUnlocked(prof, l) && !prof.progress.done[l.id]) || LEVEL_BY_ID.c1l1; }
    this.detail(el, inst);
  },
  detail(el, inst) {
    const d = el.querySelector('.det'), spec = inst.sel, prof = G.profile;
    if (!spec) { d.innerHTML = ''; return; }
    const bio = BIOMES[spec.biome];
    const rec = Math.round(spec.baseLevel * 1.25 + (inst.threat - 1) * 2.7);
    d.innerHTML = `<div style="height:150px;border:2px solid #5c4a35;border-radius:3px;background:linear-gradient(${rgbCss(bio.env.zenith)},${rgbCss(bio.env.horizon)} 60%,${rgbCss(hexRGB(BLOCK_DEF[bio.ground].top || BLOCK_DEF[bio.ground].side))} 61%)"></div>
      <div style="font-family:var(--fontH);font-size:26px;line-height:1.1">${spec.name}</div>
      <div class="gold">${bio.name}${spec.chapter ? ' · Kapitel ' + spec.chapter : ''}</div>
      <div>${spec.desc || ''}</div>
      <div><b>Ziel:</b> ${OBJECTIVES[spec.obj] ? OBJECTIVES[spec.obj].name : '?'}${spec.boss ? ' – ' + BOSS_DEFS[spec.boss].name : ''}</div>
      <div><b>Empfohlene Macht:</b> <span style="color:${G.stats && G.stats.gearPower >= rec ? '#8f8' : '#f98'}">${rec}</span> <span class="muted">(deine: ${G.stats ? G.stats.gearPower : '?'})</span></div>
      <div><b>Bedrohung:</b> <span class="thr"></span></div>
      <div class="muted" style="font-size:13px">Höhere Bedrohung: stärkere Gegner, bessere Beute (bis Stufe ${prof.progress.threatMax} freigeschaltet).</div>
      <div style="flex:1"></div><button class="btn primary go">Mission starten</button><button class="btn small close">Schließen</button>`;
    const thr = d.querySelector('.thr');
    for (let t = 1; t <= prof.progress.threatMax; t++) { const b = document.createElement('button'); b.className = 'btn small'; b.style.cssText = `width:auto;padding:3px 9px;margin:2px;${t === inst.threat ? 'outline:2px solid var(--gold)' : ''}`; b.textContent = t; b.onclick = () => { inst.threat = t; this.detail(el, inst); }; thr.appendChild(b); }
    d.querySelector('.go').onclick = () => { AUDIO.play('portal', 0.8); GAME.startLevel(spec, inst.threat); };
    d.querySelector('.close').onclick = () => UI.close();
  },
});

// ---------- Levelkarte ----------
UI.reg('levelmap', {
  build(el) {
    el.innerHTML = `<div class="panel"><h2>${G.run.title}</h2><canvas width="512" height="512" style="width:min(70vh,86vw);height:min(70vh,86vw);image-rendering:pixelated;display:block;border:2px solid #4c3d2c"></canvas><div class="muted" style="margin-top:8px">Gelb: Truhen · Orange: Leuchtfeuer · Blau: Portal · Weiß: Ziele · Rot: Gegner</div></div>`;
    const cv = el.querySelector('canvas'), g = cv.getContext('2d'), run = G.run, L = run.L;
    const sc = 512 / Math.max(L.W, L.D);
    const img = g.createImageData(512, 512);
    for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
      const wx = Math.floor(x / sc), wz = Math.floor(y / sc), i = (y * 512 + x) * 4;
      if (wx >= L.W || wz >= L.D) continue;
      const k = wz * L.W + wx;
      if (!run.explored[k]) { img.data[i] = 20; img.data[i + 1] = 16; img.data[i + 2] = 12; img.data[i + 3] = 255; continue; }
      const wk = L.walk[k], h = L.hmap[k];
      const sh = 0.6 + h * 0.025;
      if (wk === 1) { img.data[i] = 170 * sh; img.data[i + 1] = 150 * sh; img.data[i + 2] = 110 * sh; }
      else if (wk === 2) { img.data[i] = 230; img.data[i + 1] = 90; img.data[i + 2] = 30; }
      else { img.data[i] = 50 * sh; img.data[i + 1] = 44 * sh; img.data[i + 2] = 36 * sh; }
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const dot = (x, z, c, r = 4) => { g.fillStyle = c; g.beginPath(); g.arc(x * sc, z * sc, r, 0, TAU); g.fill(); g.strokeStyle = '#000'; g.stroke(); };
    for (const p of run.props) { if (!run.isExplored(p)) continue; if (p.kind === 'chest') dot(p.x, p.z, p.done ? '#665' : '#ffd040'); if (p.kind === 'shrine') dot(p.x, p.z, p.lit ? '#ffb040' : '#8090b0'); if (p.kind === 'portal') dot(p.x, p.z, '#80d0ff', 6); }
    for (const m of run.questMarkers()) dot(m[0], m[1], m[2] || '#fff', 5);
    const p = G.player; dot(p.x, p.z, '#ffffff', 6);
  },
});

// ---------- Ergebnis ----------
