// Hilfe: Steuerung für Tastatur, Maus, Touch, Gamepad + Spieltipps.
import { h, icon, kbd } from '../dom.js';
import { pageHeader } from './common.js';

const K = (...keys) => h('span.keys', keys.map((k) => (typeof k === 'string' ? kbd(k) : k)));
const A = (dir) => h('span.kbd.kbd-ico', icon('arrow' + dir));
const T = (t) => h('span.ctl-txt', t);
const or = () => h('span.or', 'oder');

export function createHelpScreen(ui) {
  const head = pageHeader(ui, { title: 'Hilfe & Steuerung', icon: 'help', sub: 'Tastatur, Maus, Touch und Gamepad – alles geht' });
  const rows = [
    ['lane', 'Spur wechseln', K(A('Left'), A('Right'), or(), 'A', 'D'), T('Wischen ← / →'), T('Wischen ← / →'), K('◀', '▶', or(), 'Stick')],
    ['jump', 'Springen', K(A('Up'), or(), 'W', 'Leertaste'), T('Wischen nach oben'), T('Wischen nach oben'), K('A', or(), '▲')],
    ['shrink', 'Schrumpf-Roll / Schnellfall', K(A('Down'), or(), 'S'), T('Wischen nach unten'), T('Wischen nach unten'), K('B', or(), '▼')],
    ['homing', 'Homing-Angriff', K('F', 'Enter', 'J'), T('Klick'), T('Tippen'), K('X')],
    ['dash', 'Dash zünden', K('Shift', 'E', 'Q'), T('Dash-Knopf klicken'), T('Dash-Knopf tippen'), K('RB', 'RT')],
    ['pause', 'Pause', K('Esc', 'P'), T('Pause-Knopf'), T('Pause-Knopf'), K('Start')],
  ];
  const table = h('div.ctl-table',
    h('div.ctl-row.ctl-head', h('span'), h('span.ch', icon('keyboard'), 'Tastatur'), h('span.ch', icon('mouse'), 'Maus'), h('span.ch', icon('touch'), 'Touch'), h('span.ch', icon('gamepad'), 'Gamepad')),
    rows.map(([ic, label, ...cols], i) => h('div.ctl-row', { style: `--i:${i}` }, h('span.ctl-act', icon(ic), h('b', label)), cols.map((c, k) => h('span.ctl-c', { 'data-l': ['Tastatur', 'Maus', 'Touch', 'Gamepad'][k] }, c)))));

  const tips = [
    ['shard', 'Splitter sind dein Schutz', 'Mit mindestens einem Splitter überstehst du einen Treffer – du verlierst sie dann aber. Ohne Splitter ist der Lauf vorbei.'],
    ['dash', 'Dash-Leiste', 'Splitter und Bots füllen die Leiste. Voll? Dash zünden: superschnell, unverwundbar, zieht Splitter an.'],
    ['homing', 'Homing-Angriff', 'Erscheint das Zielkreuz über einem Bot: klicken, tippen oder F. Mehrere Bots hintereinander = Kette.'],
    ['boss', 'Boss VEKTOR', 'Weiche Minen und Lasern aus. Wenn er verwundbar ist, folge der Pfeil-Abfolge in der Bildmitte.'],
    ['target', 'Missionen & Rang', 'Drei Missionen gleichzeitig. Alle erfüllt = Rang +1 – und dein Rang ist dein Punkte-Multiplikator.'],
    ['capsule', 'Power-ups', 'Magnet, Schutzblase, ×2-Punkte, Dash-Füllung und Mega-Splitter. Upgrades im Shop verlängern sie.'],
  ];
  const tipsEl = h('div.tips', tips.map(([ic, t, d], i) => h('div.tip', { style: `--i:${i}` }, h('span.tip-ico', icon(ic)), h('div', h('b', t), h('p', d)))));

  const panel = h('div.help-panel.glass',
    h('div.panel-title', icon('gamepad'), h('span', 'Steuerung')), table,
    h('div.panel-title', icon('sparkle'), h('span', 'Tipps')), tipsEl);
  const el = h('section.scr-help.page.page-wide', head.el, panel);
  return { name: 'help', el, view: 'other', enter() {} };
}
