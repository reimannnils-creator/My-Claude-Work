// Einstellungen: Grafik, Audio, Steuerung, Profil, Daten.
import { h, btn, icon, setKids } from '../dom.js';
import { pageHeader, toggle, segmented, slider } from './common.js';

export function settingRow(ic, label, desc, control) {
  return h('div.set-row', h('span.set-ico', icon(ic)), h('div.set-txt', h('b', label), desc ? h('small', desc) : null), h('div.set-ctl', control));
}

/** Audio-Regler (auch im Pause-Menü genutzt) */
export function audioRows(ui) {
  const st = ui.save.data.settings;
  let lastPreview = 0;
  const music = slider(st.musicVolume, (v) => ui.setting('musicVolume', v));
  const sfx = slider(st.sfxVolume, (v, final) => {
    ui.setting('sfxVolume', v);
    const now = performance.now();
    if (final || now - lastPreview > 140) { lastPreview = now; ui.sfx('uiClick'); }
  });
  return {
    rows: [settingRow('music', 'Musik', null, music.el), settingRow('sound', 'Effekte', null, sfx.el)],
    sync() { music.set(ui.save.data.settings.musicVolume); sfx.set(ui.save.data.settings.sfxVolume); },
  };
}

export function createSettingsScreen(ui) {
  const { save } = ui;
  const head = pageHeader(ui, { title: 'Einstellungen', icon: 'gear', sub: 'Änderungen werden sofort gespeichert' });
  const body = h('div.set-body');
  const panel = h('div.set-panel.glass', body);
  const el = h('section.scr-settings.page.page-wide', head.el, panel);

  function render() {
    const st = save.data.settings;
    const quality = segmented([
      { id: 'low', label: 'Niedrig' }, { id: 'medium', label: 'Mittel' }, { id: 'high', label: 'Hoch' }, { id: 'ultra', label: 'Ultra' },
    ], st.quality, (v) => ui.setting('quality', v));
    const touch = segmented([{ id: 'auto', label: 'Auto' }, { id: 'on', label: 'An' }, { id: 'off', label: 'Aus' }], st.touchButtons, (v) => ui.setting('touchButtons', v));
    const audio = audioRows(ui);
    const nameInp = h('input.text', { type: 'text', maxlength: '16', value: save.data.playerName || 'Spieler', spellcheck: 'false', autocomplete: 'off' });
    nameInp.addEventListener('change', () => {
      const v = nameInp.value.trim().slice(0, 16) || 'Spieler';
      nameInp.value = v;
      save.data.playerName = v;
      save.persist();
      ui.bus.emit('save:changed', { key: 'playerName' });
      ui.toast({ kind: 'info', icon: 'user', title: 'Name gespeichert', text: v });
    });
    const fs = toggle(!!document.fullscreenElement, (v) => {
      try { if (v) document.documentElement.requestFullscreen(); else if (document.fullscreenElement) document.exitFullscreen(); } catch { fs.set(false); }
    });
    const section = (title, ic, rows) => h('div.set-sec', h('h3', icon(ic), title), rows);
    setKids(body,
      h('div.set-col',
        section('Grafik', 'monitor', [
          settingRow('sparkle', 'Qualität', 'Niedrig = mehr FPS, Ultra = volle Pracht', quality.el),
          settingRow('fullscreen', 'Vollbild', null, fs.el),
          settingRow('chart', 'FPS-Anzeige', null, toggle(st.showFps, (v) => ui.setting('showFps', v)).el),
          settingRow('shake', 'Kamerawackeln', 'Bei Treffern und Explosionen', toggle(st.cameraShake, (v) => ui.setting('cameraShake', v)).el),
          settingRow('motion', 'Reduzierte Bewegung', 'Weniger Animationen und Effekte', toggle(st.reducedMotion, (v) => ui.setting('reducedMotion', v)).el),
        ]),
        section('Audio', 'sound', audio.rows)),
      h('div.set-col',
        section('Steuerung', 'gamepad', [
          settingRow('touch', 'Touch-Knöpfe', 'Dash- und Pause-Knopf groß anzeigen', touch.el),
          settingRow('keyboard', 'Tastenbelegung', 'Übersicht unter „Hilfe“', btn({ label: 'Hilfe', icon: 'help', cls: 'btn-ghost btn-sm', onClick: () => ui.show('help') })),
        ]),
        section('Profil', 'user', [settingRow('edit', 'Spielername', 'Erscheint in der Rangliste', nameInp)]),
        section('Daten', 'reset', [settingRow('warn', 'Fortschritt zurücksetzen', 'Löscht Splitter, Kugeln, Missionen und Rekorde', btn({ label: 'Zurücksetzen', icon: 'reset', cls: 'btn-danger btn-sm', onClick: resetAll }))]),
        h('p.set-foot', icon('info'), save.storageAvailable ? 'Spielstand wird lokal im Browser gespeichert.' : 'Achtung: Speicher nicht verfügbar – Fortschritt geht beim Schließen verloren.')),
    );
  }

  async function resetAll() {
    const ok = await ui.confirm({ title: 'Wirklich alles zurücksetzen?', text: 'Splitter, Prismen, Kugeln, Upgrades, Missionen, Erfolge und Rekorde werden gelöscht. Das kann nicht rückgängig gemacht werden.', icon: 'warn', yes: 'Alles löschen', danger: true });
    if (!ok) return;
    save.reset();
    ui.applySettings('quality');
    ui.applySettings('musicVolume');
    ui.toast({ kind: 'info', icon: 'reset', title: 'Fortschritt zurückgesetzt', text: 'Viel Spaß beim Neustart!' });
    ui.show('menu');
  }

  return { name: 'settings', el, view: 'other', enter: render, refresh() { /* Eingaben nicht während Bearbeitung neu bauen */ } };
}
