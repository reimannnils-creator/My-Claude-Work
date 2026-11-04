// Bestätigungs-Dialog (Promise<boolean>). Enter = Ja, Esc = Nein.
import { h, btn, icon, setKids } from '../dom.js';

export function createConfirm(ui) {
  const box = h('div.dialog.glass');
  const el = h('div.ov-confirm.modal', box);
  let resolver = null;
  let open = false;

  function finish(v) {
    if (!open) return;
    open = false;
    ui.closeOverlay(api);
    const r = resolver; resolver = null;
    r && r(v);
  }

  const api = {
    el,
    isOpenNow: () => open,
    ask({ title, text, icon: ic = 'info', yes = 'Ja', no = 'Abbrechen', danger = false }) {
      if (open) finish(false);
      setKids(box,
        h('span.dlg-ico' + (danger ? '.danger' : ''), icon(ic)),
        h('h2', title),
        text ? h('p', text) : null,
        h('div.dlg-btns',
          btn({ label: no, cls: 'btn-ghost', key: 'Esc', onClick: () => finish(false) }),
          btn({ label: yes, cls: danger ? 'btn-danger' : 'btn-play', key: 'Enter', primary: true, sfx: danger ? 'uiClick' : 'uiOpen', onClick: () => finish(true) })));
      open = true;
      ui.openOverlay(api);
      ui.sfx('uiOpen');
      return new Promise((res) => { resolver = res; });
    },
    back() { finish(false); },
    close() { if (open) { open = false; const r = resolver; resolver = null; r && r(false); } },
  };
  el.addEventListener('pointerdown', (e) => { if (e.target === el) finish(false); });
  return api;
}
