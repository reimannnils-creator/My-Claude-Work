// Wiederbelebungs-Dialog: Kosten in Prismen, Countdown-Ring, Ja (Enter) / Nein (Esc).
import { h, btn, icon, setKids } from '../dom.js';

const RC = 2 * Math.PI * 46;

export function createReviveOverlay(ui) {
  const { game, save } = ui;
  const ringWrap = h('span.rv-ringwrap', { html: `<svg viewBox="0 0 100 100" class="rv-ring"><circle cx="50" cy="50" r="46" class="rv-bg"/><circle cx="50" cy="50" r="46" class="rv-fg" transform="rotate(-90 50 50)" stroke-dasharray="${RC.toFixed(2)}" stroke-dashoffset="0"/></svg>` });
  const ringSvg = ringWrap.firstChild;
  const ringFg = ringSvg.querySelector('.rv-fg');
  const secs = h('b.rv-s', '5');
  const cost = h('div.rv-cost');
  const btns = h('div.rv-btns');
  const note = h('p.rv-note');
  const box = h('div.rv-box.glass',
    h('div.rv-top', h('div.rv-timer', ringWrap, h('span.rv-heart', icon('revive')), secs)),
    h('h2', 'Zweite Chance?'),
    h('p.rv-sub', 'Weiterlaufen, wo du aufgehört hast.'),
    cost, btns, note);
  const el = h('div.ov-revive.modal', box);

  let t = 0, total = 5, done = false, offer = null;

  function yes() {
    if (done) return;
    if (!offer.free && !offer.canAfford) { ui.sfx('uiError'); return; }
    done = true;
    ui.sfx('uiBuy');
    try { game.revive(); } catch (e) { console.error(e); }
    ui.closeOverlay(api);
  }
  function no() {
    if (done) return;
    done = true;
    try { game.declineRevive(); } catch (e) { console.error(e); }
    ui.closeOverlay(api);
  }

  const api = {
    el,
    open(p = {}) {
      offer = { cost: 1, timeout: 5, free: false, canAfford: true, count: 0, ...p };
      if (offer.canAfford === undefined) offer.canAfford = save.data.prisms >= offer.cost;
      total = Math.max(1, offer.timeout || 5);
      t = total;
      done = false;
      const can = offer.free || offer.canAfford;
      setKids(cost, offer.free
        ? h('span.rv-free', icon('sparkle'), 'Gratis!')
        : h('span.rv-price' + (can ? '' : '.cant'), icon('prism'), h('b', String(offer.cost)), offer.cost === 1 ? ' Prisma' : ' Prismen'),
        offer.free ? null : h('small.rv-have', 'Du hast ', icon('prism'), String(save.data.prisms)));
      setKids(btns,
        btn({ label: 'Nein', cls: 'btn-ghost btn-lg', key: 'Esc', onClick: no }),
        btn({ label: offer.free ? 'Gratis weiter' : 'Weiterlaufen', icon: 'revive', cls: 'btn-play btn-lg' + (can ? '' : ' cant'), key: 'Enter', primary: true, sfx: 'none', disabled: !can, onClick: yes }));
      note.textContent = can ? (offer.count ? `Jede weitere Chance in diesem Lauf kostet mehr.` : '') : 'Nicht genug Prismen – verdiene welche mit Missionen und dem Tagesbonus.';
      box.classList.toggle('poor', !can);
      ringFg.setAttribute('stroke-dashoffset', '0');
      secs.textContent = String(Math.ceil(t));
      ui.sfx('uiOpen');
    },
    close() { },
    back: no,
    primary: yes,
    update(dt) {
      if (done) return;
      t -= dt;
      ringFg.setAttribute('stroke-dashoffset', (RC * (1 - Math.max(0, t) / total)).toFixed(2));
      const s = Math.max(0, Math.ceil(t));
      if (secs.textContent !== String(s)) { secs.textContent = String(s); if (s > 0 && s <= 3) ui.sfx('uiHover'); }
      if (t <= 0) {
        // GAMEPLAY hat evtl. eigenen Timeout – nur ablehnen, wenn noch offen
        if (game.state === 'reviveOffer' || game.state === undefined) no();
        else { done = true; ui.closeOverlay(api); }
      }
    },
  };
  return api;
}
