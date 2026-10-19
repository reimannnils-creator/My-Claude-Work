// Lager-Händler: Schmiedin, Runenschmied, Händlerin, Auftragsbrett (Lager-Nebenquests).

function allGear() { const prof = G.profile; const eq = EQUIP_SLOTS.map((s) => prof.equip[s]).filter(Boolean); return eq.concat(prof.inv.filter((it) => it.kind !== 'book')); }
function isEquipped(it) { return EQUIP_SLOTS.some((s) => G.profile.equip[s] === it); }
function shopFrame(el, title, who, sub) {
  el.innerHTML = `<div class="panel" style="width:min(1120px,96vw);height:min(740px,94vh);display:grid;grid-template-columns:1fr 420px;grid-template-rows:auto 1fr;gap:12px">
    <div style="grid-column:1/-1;display:flex;justify-content:space-between;align-items:flex-end"><div><div class="ptitle" style="margin:0">${title}</div><div class="muted">${who} · ${sub}</div></div><div class="cur" style="font-size:16px"></div></div>
    <div class="left scroll" style="min-height:0;display:grid;grid-template-columns:repeat(auto-fill,64px);gap:6px;align-content:start"></div>
    <div class="right scroll" style="min-height:0;display:flex;flex-direction:column;gap:8px"></div></div>`;
  const cur = () => { el.querySelector('.cur').innerHTML = `<span class="gold">◆ ${fmt(G.profile.gold)}</span> Gold &nbsp; <span style="color:#9ef">◇ ${G.profile.shards}</span> Splitter &nbsp; <span style="color:#d8b4ff">✧ ${G.profile.runePoints}</span> Runenpunkte`; };
  cur(); return cur;
}
function btn(parent, text, cls, fn, disabled) { const b = document.createElement('button'); b.className = 'btn small ' + (cls || ''); b.innerHTML = text; b.disabled = !!disabled; b.onclick = () => { AUDIO.play('uiClick', 0.5); fn(); }; parent.appendChild(b); return b; }
function smithMaxPower() { return Math.round(G.profile.level * 1.4 + 6); }

UI.reg('smith', {
  build(el, d, inst) {
    const prof = G.profile;
    const cur = shopFrame(el, 'Schmiede', 'Hilde, Schmiedin', `Schmiedestufe ${prof.smith}/3`);
    const draw = () => {
      cur();
      const left = el.querySelector('.left'), right = el.querySelector('.right'); left.innerHTML = '';
      for (const it of allGear().filter((x) => x.kind !== 'talisman')) left.appendChild(itemSlot(it, { sel: inst.sel === it, equipped: isEquipped(it), onClick: (x) => { inst.sel = x; draw(); }, compare: false }));
      right.innerHTML = '';
      const it = inst.sel;
      if (!it) { right.innerHTML = `<div class="lore"><p>„Na, was soll’s denn sein? Ich mach dein Zeug schärfer, stärker – oder ich würfel die Eigenschaften neu. Kostet dich aber was.“</p><p class="muted">Wähle links einen Gegenstand.</p></div>`; }
      else {
        const box = document.createElement('div'); box.innerHTML = UI.itemTipHTML(it); right.appendChild(box);
        // Verbessern
        const maxP = smithMaxPower(), cost = upgradeCost(it);
        const up = document.createElement('div'); up.className = 'panel'; up.style.padding = '10px';
        up.innerHTML = `<b>Verbessern</b> <span class="muted">(+1 Macht, höchstens ${maxP})</span><br>`;
        btn(up, `Verbessern für <span class="gold">${cost} Gold</span>`, 'primary', () => { if (prof.gold < cost) return UI.toast('Zu wenig Gold', 'warn'); prof.gold -= cost; it.upg = (it.upg || 0) + 1; AUDIO.play('slam', 0.5); FXK.sparkle(G.player.x, G.player.y + 1, G.player.z); afterEquipChange(); draw(); }, itemPower(it) >= maxP || it.kind === 'artifact');
        right.appendChild(up);
        // Neu würfeln
        if (it.effects.length) {
          const rr = document.createElement('div'); rr.className = 'panel'; rr.style.padding = '10px';
          const need = [0, 1, 2, 3][it.rarity];
          rr.innerHTML = `<b>Eigenschaft neu würfeln</b> <span class="muted">(Kosten steigen mit jedem Würfeln)</span>${prof.smith < need ? `<div style="color:#f98">Benötigt Schmiedestufe ${need}.</div>` : ''}`;
          it.effects.forEach((e, i) => { const c = rerollCost(it); btn(rr, `${effectText(e)} → neu (${c} Splitter)`, '', () => { if (prof.shards < c) return UI.toast('Zu wenig Splitter', 'warn'); prof.shards -= c; rerollEffect(RNG((Math.random() * 1e9) | 0), it, i, Math.max(1, Math.ceil(prof.level / 4))); AUDIO.play('magic', 0.6); afterEquipChange(); draw(); }, prof.smith < need).style.cssText = 'display:block;width:100%;text-align:left;font-family:var(--font);font-size:13px;margin:4px 0'; });
          right.appendChild(rr);
        }
      }
      // Ausbau
      if (prof.smith < 3) { const ex = document.createElement('div'); ex.className = 'panel'; ex.style.padding = '10px'; const g = [0, 400, 1200][prof.smith], s = [0, 3, 8][prof.smith]; ex.innerHTML = `<b>Schmiede ausbauen</b> (Stufe ${prof.smith + 1}) – erlaubt Neu-Würfeln seltenerer Gegenstände.<br>`; btn(ex, `Ausbauen: ${g} Gold, ${s} Splitter`, '', () => { if (prof.gold < g || prof.shards < s) return UI.toast('Nicht genug Mittel', 'warn'); prof.gold -= g; prof.shards -= s; prof.smith++; AUDIO.play('levelUp', 0.7); UI.toast('Die Schmiede wurde ausgebaut!', 'gold'); draw(); }); right.appendChild(ex); }
      btn(right, 'Schließen', '', () => UI.close());
    };
    draw();
  },
});

UI.reg('enchanter', {
  build(el, d, inst) {
    const prof = G.profile;
    const cur = shopFrame(el, 'Runenschmiede', 'Oswin, Runenschmied', 'Runenbücher einsetzen und verstärken');
    const draw = () => {
      cur();
      const left = el.querySelector('.left'), right = el.querySelector('.right'); left.innerHTML = '';
      for (const it of allGear().filter((x) => x.kind === 'melee' || x.kind === 'ranged' || ARMOR_KINDS.includes(x.kind))) left.appendChild(itemSlot(it, { sel: inst.sel === it, equipped: isEquipped(it), onClick: (x) => { inst.sel = x; draw(); }, compare: false }));
      right.innerHTML = '';
      const it = inst.sel;
      const books = prof.inv.filter((x) => x.kind === 'book');
      if (!it) { right.innerHTML = `<div class="lore"><p>„Ahh, ein Runenbuch! Weißt du, die Bücher flüstern mir, wohin sie gehören. Gib mir einen Gegenstand, und ich lasse die Rune einziehen.“</p><p class="muted">Du hast ${books.length} Runenbuch/-bücher. Runenpunkte erhältst du bei jedem Stufenaufstieg.</p></div>`; }
      else {
        const box = document.createElement('div'); box.innerHTML = UI.itemTipHTML(it); right.appendChild(box);
        const gear = gearOf(it.kind);
        // vorhandene Runen verstärken
        it.enchants.forEach((en, i) => {
          const p = document.createElement('div'); p.className = 'panel'; p.style.padding = '8px';
          p.innerHTML = `<div class="ench">✧ ${enchantText(en)}</div>`;
          if (en.t < 3) { const c = enchantCost(it, { t: en.t + 1 }); btn(p, `Auf Stufe ${ROMAN[en.t]} steigern (${c} Runenpunkte, 1 Splitter)`, 'primary', () => { if (prof.runePoints < c || prof.shards < 1) return UI.toast('Nicht genug Runenpunkte/Splitter', 'warn'); prof.runePoints -= c; prof.shards -= 1; en.t++; AUDIO.play('magic', 0.8); afterEquipChange(); draw(); }); }
          btn(p, 'Rune lösen (Runenpunkte zurück)', '', () => { prof.runePoints += [0, 1, 3, 6][en.t]; it.enchants.splice(i, 1); AUDIO.play('uiClose', 0.6); afterEquipChange(); draw(); });
          right.appendChild(p);
        });
        if (it.enchants.length < (it.enchSlots || 1)) {
          const p = document.createElement('div'); p.className = 'panel'; p.style.padding = '8px';
          const fit = books.filter((b) => DB.enchants[b.ref] && DB.enchants[b.ref].gear === gear && !it.enchants.some((e) => e.id === b.ref));
          p.innerHTML = `<b>Freier Runenplatz</b><div class="muted" style="font-size:13px">Passende Runenbücher (${fit.length}):</div>`;
          for (const b of fit) { const c = enchantCost(it, { t: 1 }); btn(p, `${DB.enchants[b.ref].name} einsetzen (${c} Runenpunkte, 1 Splitter)`, '', () => { if (prof.runePoints < c || prof.shards < 1) return UI.toast('Nicht genug Runenpunkte/Splitter', 'warn'); prof.runePoints -= c; prof.shards -= 1; prof.inv.splice(prof.inv.indexOf(b), 1); it.enchants.push({ id: b.ref, t: 1 }); AUDIO.play('magic', 1); UI.toast('Rune eingesetzt: ' + DB.enchants[b.ref].name, 'epic'); afterEquipChange(); draw(); }).style.cssText = 'display:block;width:100%;text-align:left;font-family:var(--font);font-size:14px;margin:4px 0'; }
          if (!fit.length) p.innerHTML += '<div class="muted">Keine passenden Runenbücher. Runenbücher findest du in Truhen und bei der Händlerin.</div>';
          right.appendChild(p);
        }
      }
      btn(right, 'Schließen', '', () => UI.close());
    };
    draw();
  },
});

UI.reg('shop', {
  build(el, d, inst) {
    const prof = G.profile, wander = d && d.kind === 'wander';
    if (!inst.stock) {
      const seed = wander ? (G.run.spec.seed + 99) : prof.merchantSeed;
      const r = RNG(seed);
      const pw = Math.max(1, Math.round(prof.level * 1.25 + 2));
      inst.stock = [];
      const n = wander ? 5 : 9;
      for (let i = 0; i < n; i++) inst.stock.push(genItem(r, { power: pw + r.int(-1, 2), threat: Math.ceil(prof.level / 4) + 1, luck: wander ? 0.8 : 0.3, minRarity: i < 2 ? 1 : 0 }));
      for (let i = 0; i < (wander ? 1 : 3); i++) inst.stock.push(genItem(r, { kind: 'book', power: pw }));
      inst.stock.forEach((it) => { it.isNew = false; });
    }
    const cur = shopFrame(el, wander ? 'Wanderhändlerin' : 'Marktstand', wander ? 'Ylva, Wanderhändlerin' : 'Mara, Händlerin', wander ? 'Seltene Waren, nur heute' : 'Das Sortiment wechselt nach jeder Mission');
    const draw = () => {
      cur();
      const left = el.querySelector('.left'), right = el.querySelector('.right'); left.innerHTML = '';
      for (const it of inst.stock) left.appendChild(itemSlot(it, { sel: inst.sel === it, onClick: (x) => { inst.sel = x; draw(); } }));
      right.innerHTML = '';
      if (inst.sel) {
        const it = inst.sel, price = Math.round(itemPrice(it) * (wander ? 1.3 : 1));
        const box = document.createElement('div'); box.innerHTML = UI.itemTipHTML(it, equippedFor(it)); right.appendChild(box);
        btn(right, `Kaufen für <span class="gold">${fmt(price)} Gold</span>`, 'primary', () => { if (prof.gold < price) return UI.toast('Zu wenig Gold', 'warn'); if (prof.inv.length >= INV_MAX) return UI.toast('Inventar voll', 'warn'); prof.gold -= price; inst.stock.splice(inst.stock.indexOf(it), 1); it.isNew = true; prof.inv.unshift(it); inst.sel = null; AUDIO.play('coin', 0.9); UI.toast('Gekauft: ' + itemName(it), 'good'); draw(); });
      } else right.innerHTML = `<div class="lore"><p>${wander ? '„Psst! Ich hab Sachen, die findest du sonst nirgends.“' : '„Willkommen! Schau dich ruhig um – alles frisch aus den Ostlanden.“'}</p></div>`;
      if (!wander) {
        const lb = document.createElement('div'); lb.className = 'panel'; lb.style.padding = '10px';
        const lp = Math.round(120 + prof.level * 25);
        lb.innerHTML = '<b>Glücksbeutel</b><div class="muted" style="font-size:13px">Ein zufälliger Gegenstand – mit etwas Glück selten oder besser.</div>';
        btn(lb, `Glücksbeutel kaufen (${lp} Gold)`, '', () => { if (prof.gold < lp) return UI.toast('Zu wenig Gold', 'warn'); prof.gold -= lp; const it = genItem(RNG((Math.random() * 1e9) | 0), { power: prof.level * 1.25 + 2, threat: Math.ceil(prof.level / 4) + 1, luck: 0.6 }); prof.inv.unshift(it); UI.lootFeed(it); AUDIO.play('chest', 0.8); draw(); });
        right.appendChild(lb);
      }
      btn(right, 'Schließen', '', () => UI.close());
    };
    draw();
  },
});

// ---------- Lager-Nebenquests (Auftragsbrett der Ältesten) ----------
const HUB_QUEST_TYPES = [
  { k: 'kills', make: (r, prof) => { const bi = r.pick(BIOME_ORDER.slice(0, Math.max(1, Math.min(8, chapterReached(prof))))); return { k: 'kills', biome: bi, n: 25 + r.int(0, 25), t: `Besiege Gegner in ${BIOMES[bi].name}` }; } },
  { k: 'elites', make: (r) => ({ k: 'elites', n: 3 + r.int(0, 4), t: 'Besiege Verderbte' }) },
  { k: 'chests', make: (r) => ({ k: 'chests', n: 6 + r.int(0, 6), t: 'Öffne Truhen' }) },
  { k: 'sides', make: (r) => ({ k: 'sides', n: 2 + r.int(0, 3), t: 'Erfülle Nebenquests in Missionen' }) },
  { k: 'secrets', make: (r) => ({ k: 'secrets', n: 1 + r.int(0, 1), t: 'Finde verborgene Räume' }) },
  { k: 'threat', make: (r, prof) => ({ k: 'threat', n: 1, lvl: Math.min(prof.progress.threatMax, 2 + r.int(0, 3)), t: 'Schließe eine Mission auf hoher Bedrohung ab' }) },
  { k: 'lore', make: (r) => ({ k: 'lore', n: 2 + r.int(0, 2), t: 'Lies alte Inschriften' }) },
  { k: 'rescue', make: (r) => ({ k: 'rescue', n: 4 + r.int(0, 4), t: 'Befreie Gefangene' }) },
];
const HUB_QUEST_FLAVOR = ['Die Dorfwache bittet um Hilfe.', 'Bäckerin Frieda hat eine Bitte.', 'Wenna braucht Daten für ihre Karten.', 'Der Müller hat schlecht geschlafen.', 'Ein Bote aus den Ostlanden wartet.', 'Kind Lotte hat dich bewundert.'];
function chapterReached(prof) { let c = 1; for (let n = 1; n <= 8; n++) if (prof.progress.done[`c${n}l1`]) c = n; return c; }
function ensureHubQuests() {
  const prof = G.profile, q = prof.quests;
  q.offers = q.offers || [];
  const r = RNG((prof.stats.levels || 0) * 31 + prof.level * 7 + 3);
  while (q.offers.length < 3) {
    const T = r.pick(HUB_QUEST_TYPES), base = T.make(r, prof);
    base.id = 'q' + (q.done.length + q.active.length + q.offers.length + 1) + '_' + r.int(1, 9999); base.got = 0; base.flavor = r.pick(HUB_QUEST_FLAVOR);
    base.reward = { gold: 120 + prof.level * 20, shards: 1 + r.int(0, 2), xp: 80 + prof.level * 15, item: r() < 0.6 };
    q.offers.push(base);
  }
}
function hubQuestLines() {
  const q = G.profile && G.profile.quests; if (!q) return [];
  return (q.active || []).map((a) => ({ text: `${a.t} (${Math.min(a.got, a.n)}/${a.n})`, done: a.got >= a.n, side: true }));
}
const HUBQ = {
  bump(k, n = 1, f) { const q = G.profile && G.profile.quests; if (!q) return; for (const a of q.active) if (a.k === k && (!f || f(a))) { const was = a.got >= a.n; a.got += n; if (!was && a.got >= a.n) UI.toast('Auftrag erfüllt – zurück zur Ältesten: ' + a.t, 'gold'); } },
  onKill(e, run) { if (e.team !== TEAM.ENEMY) return; this.bump('kills', 1, (a) => a.biome === run.spec.biome); if (e.elite) this.bump('elites'); },
};
function QUESTS_onLevelDone(spec, run) {
  HUBQ.bump('chests', run.stats.chests); HUBQ.bump('sides', run.sides.filter((s) => s.complete).length); HUBQ.bump('secrets', run.stats.secrets); HUBQ.bump('lore', run.stats.lore);
  HUBQ.bump('threat', 1, (a) => run.threat >= a.lvl);
  HUBQ.bump('rescue', run.objective && run.objective.type === 'befreien' ? run.objective.got || 0 : 0);
  // neue Marktwaren
  G.profile.merchantSeed = (G.profile.merchantSeed * 7 + 13) % 1000003;
}
UI.reg('quests', {
  build(el) {
    ensureHubQuests();
    const prof = G.profile, q = prof.quests;
    el.innerHTML = `<div class="panel" style="width:min(820px,94vw)"><h2>Aufträge der Ältesten</h2><div class="lore" style="max-width:none"><p>„Lichtwacht braucht dich nicht nur an der Front, Kind. Auch hier gibt es viel zu tun.“</p></div><div class="act"></div><div class="off" style="margin-top:10px"></div><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn small close">Schließen</button></div></div>`;
    const draw = () => {
      const act = el.querySelector('.act'), off = el.querySelector('.off');
      act.innerHTML = `<div style="font-family:var(--fontH);font-size:19px">Aktive Aufträge (${q.active.length}/3)</div>`;
      for (const a of q.active) {
        const row = document.createElement('div'); row.className = 'panel'; row.style.cssText = 'padding:8px;margin:6px 0;display:flex;justify-content:space-between;align-items:center;gap:8px';
        row.innerHTML = `<div><b>${a.t}</b> <span class="muted">(${Math.min(a.got, a.n)}/${a.n})</span><div class="muted" style="font-size:12px">${a.flavor} Belohnung: ${a.reward.gold} Gold, ${a.reward.shards} Splitter${a.reward.item ? ', Gegenstand' : ''}</div></div>`;
        if (a.got >= a.n) btn(row, 'Abgeben', 'primary', () => { q.active.splice(q.active.indexOf(a), 1); q.done.push(a.id); prof.gold += a.reward.gold; prof.shards += a.reward.shards; if (G.run && G.run.addXP) G.run.addXP(a.reward.xp); if (a.reward.item) { const it = genItem(RNG((Math.random() * 1e9) | 0), { power: prof.level * 1.25 + 3, minRarity: 1, threat: Math.ceil(prof.level / 4) + 1 }); prof.inv.unshift(it); UI.lootFeed(it); } AUDIO.play('quest', 1); UI.toast('Auftrag abgeschlossen!', 'gold'); ensureHubQuests(); draw(); });
        else btn(row, 'Abbrechen', '', () => { q.active.splice(q.active.indexOf(a), 1); draw(); });
        act.appendChild(row);
      }
      off.innerHTML = `<div style="font-family:var(--fontH);font-size:19px">Neue Aufträge</div>`;
      for (const o of q.offers) {
        const row = document.createElement('div'); row.className = 'panel'; row.style.cssText = 'padding:8px;margin:6px 0;display:flex;justify-content:space-between;align-items:center;gap:8px';
        row.innerHTML = `<div><b>${o.t}</b> <span class="muted">(${o.n})</span><div class="muted" style="font-size:12px">${o.flavor} Belohnung: ${o.reward.gold} Gold, ${o.reward.shards} Splitter${o.reward.item ? ', Gegenstand' : ''}</div></div>`;
        btn(row, 'Annehmen', 'primary', () => { if (q.active.length >= 3) return UI.toast('Höchstens 3 Aufträge gleichzeitig', 'warn'); q.offers.splice(q.offers.indexOf(o), 1); q.active.push(o); ensureHubQuests(); AUDIO.play('quest', 0.6); draw(); }, q.active.length >= 3);
        off.appendChild(row);
      }
    };
    draw();
    el.querySelector('.close').onclick = () => UI.close();
  },
});
