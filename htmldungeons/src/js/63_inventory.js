// Inventar (12 Slots, Heldenvorschau, Raster, Details, Effekte-Übersicht) und Lagertruhe.

const SLOT_LABEL = { melee: 'Nahkampf', ranged: 'Fernkampf', helm: 'Helm', chest: 'Brust', legs: 'Beine', boots: 'Stiefel', art0: 'Artefakt 1', art1: 'Artefakt 2', art2: 'Artefakt 3', tal0: 'Talisman 1', tal1: 'Talisman 2', tal2: 'Talisman 3' };
const FILTERS = [['alle', 'Alle'], ['waffen', 'Waffen'], ['ruestung', 'Rüstung'], ['artefakte', 'Artefakte'], ['talismane', 'Talismane'], ['buecher', 'Runenbücher']];
function slotKindOf(slot) { return slot.startsWith('art') ? 'artifact' : slot.startsWith('tal') ? 'talisman' : slot; }
function filterItem(it, f) {
  if (f === 'alle') return true;
  if (f === 'waffen') return it.kind === 'melee' || it.kind === 'ranged';
  if (f === 'ruestung') return ARMOR_KINDS.includes(it.kind);
  if (f === 'artefakte') return it.kind === 'artifact';
  if (f === 'talismane') return it.kind === 'talisman';
  if (f === 'buecher') return it.kind === 'book';
  return true;
}
function equipItem(it, slotHint) {
  const prof = G.profile, eq = prof.equip;
  let slot = null;
  if (SLOT_KINDS.includes(it.kind)) slot = it.kind;
  else if (it.kind === 'artifact' || it.kind === 'talisman') {
    const pre = it.kind === 'artifact' ? 'art' : 'tal';
    if (slotHint && slotHint.startsWith(pre)) slot = slotHint;
    else { for (let i = 0; i < 3; i++) if (!eq[pre + i]) { slot = pre + i; break; } if (!slot) slot = pre + '0'; }
    // gleiches Artefakt/Talisman nicht doppelt
    for (let i = 0; i < 3; i++) if (eq[pre + i] && eq[pre + i].ref === it.ref && pre + i !== slot) { UI.toast('Dieser Gegenstand ist schon ausgerüstet.', 'warn'); return false; }
  } else { UI.toast('Runenbücher setzt der Runenschmied ein.', 'warn'); return false; }
  const old = eq[slot];
  const idx = prof.inv.indexOf(it); if (idx >= 0) prof.inv.splice(idx, 1);
  eq[slot] = it; it.isNew = false;
  if (old) prof.inv.unshift(old);
  afterEquipChange();
  AUDIO.play('pickup', 0.6);
  return true;
}
function unequip(slot) {
  const prof = G.profile, it = prof.equip[slot]; if (!it) return;
  if (slot === 'melee' && !Object.values(prof.inv).some(() => true) && false) return;
  if (prof.inv.length >= INV_MAX) { UI.toast('Inventar voll!', 'warn'); return; }
  prof.equip[slot] = null; prof.inv.unshift(it); afterEquipChange(); AUDIO.play('uiClose', 0.5);
}
function afterEquipChange() { if (G.player) { G.player.refreshLook(); G.player.applyStats(); } else G.stats = computeStats(G.profile); }
function salvageItem(it) {
  const prof = G.profile, idx = prof.inv.indexOf(it); if (idx < 0) return;
  const sv = itemSalvage(it); prof.inv.splice(idx, 1); prof.gold += sv.gold; prof.shards += sv.shards;
  UI.toast(`Zerlegt: +${sv.gold} Gold${sv.shards ? ', +' + sv.shards + ' Splitter' : ''}`, 'gold'); AUDIO.play('coin', 0.7);
}

UI.reg('inventory', {
  dim: false,
  build(el, data, inst) {
    inst.filter = inst.filter || 'alle'; inst.sel = null; inst.selSlot = null;
    el.style.background = 'radial-gradient(ellipse at 34% 55%,#0000 0%,#0000 18%,#0007 40%,#000b 75%)';
    el.innerHTML = `
      <div style="position:absolute;left:2vw;top:3vh;bottom:3vh;width:min(470px,40vw);display:flex;flex-direction:column;gap:8px">
        <div class="ptitle" style="font-size:32px">Ausrüstung</div>
        <div style="display:flex;justify-content:space-between;flex:1;min-height:0">
          <div class="colL" style="display:flex;flex-direction:column;gap:8px"></div>
          <div class="colR" style="display:flex;flex-direction:column;gap:8px"></div>
        </div>
        <div class="stats panel" style="padding:10px 12px;font-size:14px;max-height:34vh" ></div>
      </div>
      <div class="panel" style="position:absolute;right:2vw;top:3vh;bottom:3vh;width:min(560px,46vw);display:flex;flex-direction:column;gap:8px;padding:14px">
        <div class="row" style="justify-content:space-between"><div class="ptitle" style="margin:0">Inventar</div><div class="cnt muted"></div></div>
        <div class="tabs" style="display:flex;gap:4px;flex-wrap:wrap"></div>
        <div class="grid scroll" style="flex:1;min-height:120px;display:grid;grid-template-columns:repeat(auto-fill,64px);gap:6px;align-content:start;padding:2px"></div>
        <div class="detail" style="min-height:120px;max-height:36vh;overflow:auto;border-top:2px solid #4c3d2c;padding-top:8px" class="scroll"></div>
        <div class="acts row" style="flex-wrap:wrap"></div>
      </div>
      <div style="position:absolute;left:50%;bottom:2vh;transform:translateX(-50%);font-size:13px;color:#ddd;text-shadow:0 1px 0 #000">Doppelklick: ausrüsten · Esc/I: schließen · Ziehen mit Maus: Held drehen</div>`;
    inst.rot = 0;
    const tabs = el.querySelector('.tabs');
    for (const [k, t] of FILTERS) { const b = document.createElement('button'); b.className = 'btn small'; b.textContent = t; b.dataset.k = k; b.onclick = () => { inst.filter = k; this.refresh(el, inst); }; tabs.appendChild(b); }
    // Held drehen per Ziehen
    let drag = null;
    el.addEventListener('mousedown', (e) => { if (e.target === el || e.target.parentElement === el) drag = e.clientX; });
    window.addEventListener('mouseup', inst._up = () => { drag = null; });
    window.addEventListener('mousemove', inst._mv = (e) => { if (drag !== null) { inst.rot += (e.clientX - drag) * 0.01; drag = e.clientX; } });
    this.refresh(el, inst);
    INPUT.exitLock();
  },
  close(inst) { window.removeEventListener('mouseup', inst._up); window.removeEventListener('mousemove', inst._mv); G.studio = false; if (G.camCtl) { G.camCtl.endCine(); G.camCtl.blend = 0; } if (G.player) G.player.yaw = inst.yaw0 ?? G.player.yaw; },
  onKey(code, inst) { if (code === 'KeyI' || code === 'Tab') UI.close('inventory'); },
  update(dt, inst) {
    const p = G.player; if (!p) return;
    G.studio = true;
    if (inst.yaw0 === undefined) inst.yaw0 = p.yaw;
    p.animate(dt, 0);
    inst.rot += dt * 0.0;
    const yaw = inst.yaw0 + inst.rot;
    p.yaw = yaw;
    // Kamera vor den Helden, Held erscheint links von der Mitte
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const d = 4.2, side = -1.25;
    G.camCtl.startCine({ pos: [p.x + fx * d + rx * side, p.y + 1.35, p.z + fz * d + rz * side], target: [p.x + rx * side * 0.35, p.y + 0.95, p.z + rz * side * 0.35], fov: 40 });
    G.camCtl.update(dt, p, G.run.world);
  },
  refresh(el, inst) {
    const prof = G.profile, eq = prof.equip;
    // Slots
    const colL = el.querySelector('.colL'), colR = el.querySelector('.colR');
    colL.innerHTML = ''; colR.innerHTML = '';
    const mk = (slot) => {
      const it = eq[slot];
      const wrap = document.createElement('div'); wrap.style.cssText = 'display:flex;align-items:center;gap:6px';
      let s;
      if (it) s = itemSlot(it, { sel: inst.selSlot === slot, onClick: () => { inst.sel = it; inst.selSlot = slot; this.refresh(el, inst); }, onDbl: () => { unequip(slot); inst.sel = null; inst.selSlot = null; this.refresh(el, inst); }, compare: false, showNew: false });
      else { s = document.createElement('div'); s.className = 'slot' + (inst.selSlot === slot ? ' sel' : ''); const im = document.createElement('img'); im.className = 'ph'; im.src = ICON.slot(slotKindOf(slot)); s.appendChild(im); s.onclick = () => { inst.selSlot = slot; inst.sel = null; inst.filter = slot.startsWith('art') ? 'artefakte' : slot.startsWith('tal') ? 'talismane' : (slot === 'melee' || slot === 'ranged') ? 'waffen' : 'ruestung'; this.refresh(el, inst); }; }
      const lab = document.createElement('div'); lab.style.cssText = 'font-size:11px;color:#c9bda2;text-shadow:0 1px 0 #000;width:62px'; lab.textContent = SLOT_LABEL[slot];
      if (colL.contains(wrap)) {}
      return [wrap, s, lab];
    };
    for (const slot of ['melee', 'ranged', 'helm', 'chest', 'legs', 'boots']) { const [w, s, l] = mk(slot); w.appendChild(s); w.appendChild(l); colL.appendChild(w); }
    for (const slot of ['art0', 'art1', 'art2', 'tal0', 'tal1', 'tal2']) { const [w, s, l] = mk(slot); l.style.textAlign = 'right'; w.appendChild(l); w.appendChild(s); colR.appendChild(w); }
    // Werte
    const S = G.stats || computeStats(prof);
    const mw = eq.melee ? itemStats(eq.melee).dmg : 5, rw = eq.ranged ? itemStats(eq.ranged).dmg : 0;
    let sh = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:2px 14px">
      <div>Stufe <b class="gold">${prof.level}</b></div><div>Macht <b class="gold">${S.gearPower}</b></div>
      <div>Leben <b>${Math.round(S.maxHp)}</b></div><div>Schutz <b>${Math.round(S.red * 100)}%</b></div>
      <div>Nahkampf <b>${Math.round(mw * (1 + S.melee))}</b></div><div>Fernkampf <b>${Math.round(rw * (1 + S.ranged))}</b></div>
      <div>Krit. Chance <b>${Math.round(S.crit * 100)}%</b></div><div>Tempo <b>${(S.speed / 5.4 * 100).toFixed(0)}%</b></div>
      <div>Essenz <b>${S.essMax}</b></div><div>Pfeile <b>${S.ammoMax}</b></div>
      <div><span class="gold">◆ ${fmt(prof.gold)}</span> Gold</div><div><span style="color:#9ef">◇ ${prof.shards}</span> Splitter · <span style="color:#d8b4ff">✧ ${prof.runePoints}</span></div></div>`;
    const sets = Object.entries(S.sets).filter(([id, n]) => n >= 2 && DB.sets[id]);
    if (sets.length) sh += `<div style="margin-top:6px;color:#9f9">${sets.map(([id, n]) => `${DB.sets[id].name} (${n}/4)`).join(' · ')}</div>`;
    // Alle Effekte
    const fx = [];
    for (const slot of EQUIP_SLOTS) { const it = eq[slot]; if (!it) continue; for (const f of fixedEffects(it)) fx.push('★ ' + effectText({ id: f.e, v: f.v })); for (const e of it.effects) fx.push('◆ ' + effectText(e)); for (const en of it.enchants) fx.push('✧ ' + enchantText(en)); if (it.kind === 'talisman') fx.push('❖ ' + DB.talismans[it.ref].name + ': ' + DB.talismans[it.ref].desc.replace('{v}', fmtVal(talismanValue(it)))); }
    for (const [id, n] of sets) for (const k of [2, 4]) { const b = DB.sets[id]['bonus' + k]; if (b && n >= k) fx.push(`▣ ${DB.sets[id].name} (${k}): ${b.desc}`); }
    sh += `<div style="margin-top:8px;font-family:var(--fontH);letter-spacing:.5px">Effekte & Verzauberungen</div><div class="scroll" style="max-height:15vh;font-size:13px;color:#cfe">${fx.length ? fx.map((f) => `<div>${f}</div>`).join('') : '<span class="muted">Noch keine.</span>'}</div>`;
    el.querySelector('.stats').innerHTML = sh;
    // Raster
    for (const b of el.querySelectorAll('.tabs .btn')) b.classList.toggle('sel', b.dataset.k === inst.filter);
    const grid = el.querySelector('.grid'); grid.innerHTML = '';
    const items = prof.inv.filter((it) => filterItem(it, inst.filter));
    el.querySelector('.cnt').textContent = `${prof.inv.length} / ${INV_MAX}`;
    for (const it of items) grid.appendChild(itemSlot(it, { sel: inst.sel === it, onClick: (x) => { inst.sel = x; inst.selSlot = null; x.isNew = false; this.refresh(el, inst); }, onDbl: (x) => { if (equipItem(x, inst.selSlot)) { inst.sel = null; this.refresh(el, inst); } } }));
    if (!items.length) grid.innerHTML = '<div class="muted" style="grid-column:1/-1;padding:10px">Keine Gegenstände in dieser Kategorie.</div>';
    // Details & Aktionen
    const det = el.querySelector('.detail'), acts = el.querySelector('.acts');
    acts.innerHTML = '';
    if (inst.sel) {
      const cmp = equippedFor(inst.sel);
      det.innerHTML = UI.itemTipHTML(inst.sel, cmp && cmp !== inst.sel ? cmp : null);
      const isEq = EQUIP_SLOTS.some((s) => eq[s] === inst.sel);
      const add = (t, cls, fn) => { const b = document.createElement('button'); b.className = 'btn small ' + cls; b.textContent = t; b.onclick = () => { AUDIO.play('uiClick', 0.5); fn(); }; acts.appendChild(b); };
      if (isEq) add('Ablegen', '', () => { unequip(inst.selSlot || EQUIP_SLOTS.find((s) => eq[s] === inst.sel)); inst.sel = null; this.refresh(el, inst); });
      else if (inst.sel.kind !== 'book') add('Ausrüsten', 'primary', () => { if (equipItem(inst.sel, inst.selSlot)) { inst.sel = null; this.refresh(el, inst); } });
      if (!isEq) add('Zerlegen', 'red', async () => { const it = inst.sel; if (it.rarity >= 2 && !(await UI.confirm('Zerlegen?', `${itemName(it)} wirklich zerlegen?`))) return; salvageItem(it); inst.sel = null; this.refresh(el, inst); });
    } else det.innerHTML = '<div class="muted">Wähle einen Gegenstand aus. Mit der Maus über einem Gegenstand siehst du einen Vergleich mit deiner Ausrüstung.</div>';
    const add2 = (t, fn) => { const b = document.createElement('button'); b.className = 'btn small'; b.textContent = t; b.onclick = () => { AUDIO.play('uiClick', 0.5); fn(); }; acts.appendChild(b); };
    add2('Sortieren', () => { prof.inv.sort((a, b) => (b.rarity - a.rarity) || (itemPower(b) - itemPower(a)) || a.kind.localeCompare(b.kind)); this.refresh(el, inst); });
    add2('Gewöhnliches zerlegen', async () => { const list = prof.inv.filter((it) => it.rarity === 0 && it.kind !== 'book'); if (!list.length) return UI.toast('Nichts zu zerlegen.'); if (!(await UI.confirm('Zerlegen', `${list.length} gewöhnliche Gegenstände zerlegen?`))) return; let g = 0; for (const it of list) { const sv = itemSalvage(it); g += sv.gold; prof.gold += sv.gold; prof.shards += sv.shards; prof.inv.splice(prof.inv.indexOf(it), 1); } UI.toast(`+${g} Gold`, 'gold'); AUDIO.play('coin', 0.8); this.refresh(el, inst); });
  },
});

UI.reg('stash', {
  build(el, d, inst) {
    el.innerHTML = `<div class="panel" style="width:min(1080px,96vw);height:min(720px,92vh);display:grid;grid-template-columns:1fr 1fr;gap:14px">
      <div style="display:flex;flex-direction:column;min-height:0"><h2>Inventar <span class="muted c1" style="font-size:16px"></span></h2><div class="g1 scroll" style="flex:1;display:grid;grid-template-columns:repeat(auto-fill,64px);gap:6px;align-content:start"></div></div>
      <div style="display:flex;flex-direction:column;min-height:0"><h2>Lagertruhe <span class="muted c2" style="font-size:16px"></span></h2><div class="g2 scroll" style="flex:1;display:grid;grid-template-columns:repeat(auto-fill,64px);gap:6px;align-content:start"></div><div class="muted" style="margin-top:6px">Klicken verschiebt Gegenstände zwischen Inventar und Truhe.</div><button class="btn small close" style="align-self:flex-end">Schließen</button></div></div>`;
    const prof = G.profile; prof.stash = prof.stash || [];
    const draw = () => {
      const g1 = el.querySelector('.g1'), g2 = el.querySelector('.g2'); g1.innerHTML = ''; g2.innerHTML = '';
      for (const it of prof.inv) g1.appendChild(itemSlot(it, { onClick: () => { if (prof.stash.length >= 200) return UI.toast('Truhe voll!', 'warn'); prof.inv.splice(prof.inv.indexOf(it), 1); prof.stash.unshift(it); UI.hideTip(); draw(); } }));
      for (const it of prof.stash) g2.appendChild(itemSlot(it, { onClick: () => { if (prof.inv.length >= INV_MAX) return UI.toast('Inventar voll!', 'warn'); prof.stash.splice(prof.stash.indexOf(it), 1); prof.inv.unshift(it); UI.hideTip(); draw(); } }));
      el.querySelector('.c1').textContent = `${prof.inv.length}/${INV_MAX}`; el.querySelector('.c2').textContent = `${prof.stash.length}/200`;
    };
    draw();
    el.querySelector('.close').onclick = () => UI.close();
  },
});
