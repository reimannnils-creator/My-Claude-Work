// OpenSheets · Tabellenkalkulation: Formeln (deutsch und englisch), mehrere Blätter, Formate, Sortieren; Import CSV/TSV/XLSX/JSON; Export XLSX/CSV/JSON.
import { createApp, $, $$, esc, zip, unzip, xml, readText, readBuf, toast, dialog, mod } from '../../shared/core.js';

const COLS = 26, ROWS = 100;
let book, cur = 0, sel = { r: 0, c: 0, r2: 0, c2: 0 }, editing = null, api, grid, fbar, nameBox, tabs, cache = new Map();
const colName = c => { let s = ''; c++; while (c) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; };
const ref = (r, c) => colName(c) + (r + 1);
const parseRef = s => { const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(s.toUpperCase()); if (!m) return null; let c = 0; for (const ch of m[1]) c = c * 26 + ch.charCodeAt(0) - 64; return { r: +m[2] - 1, c: c - 1 }; };
const sheet = () => book.sheets[cur];
const raw = (sh, r, c) => sh.cells[ref(r, c)]?.v ?? '';

// ---------- Formel-Engine ----------
const FN = {
  SUM: a => flat(a).filter(isNum).reduce((s, x) => s + x, 0), AVERAGE: a => { const n = flat(a).filter(isNum); return n.length ? n.reduce((s, x) => s + x, 0) / n.length : err('#DIV/0!'); },
  MIN: a => Math.min(...flat(a).filter(isNum)), MAX: a => Math.max(...flat(a).filter(isNum)), COUNT: a => flat(a).filter(isNum).length, COUNTA: a => flat(a).filter(x => x !== '' && x != null).length,
  IF: ([c, a, b]) => truthy(c) ? a : (b ?? false), ROUND: ([x, d]) => { const p = 10 ** (d || 0); return Math.round(num(x) * p) / p; }, ABS: ([x]) => Math.abs(num(x)),
  AND: a => flat(a).every(truthy), OR: a => flat(a).some(truthy), NOT: ([x]) => !truthy(x), CONCAT: a => flat(a).join(''), LEN: ([s]) => String(s ?? '').length,
  UPPER: ([s]) => String(s).toUpperCase(), LOWER: ([s]) => String(s).toLowerCase(), TODAY: () => new Date().toLocaleDateString('de-DE'), SQRT: ([x]) => Math.sqrt(num(x)), POWER: ([a, b]) => num(a) ** num(b),
  SUMIF: ([rng, crit, sr]) => { const r = flat([rng]), s = sr ? flat([sr]) : r, t = critTest(crit); return r.reduce((acc, x, i) => t(x) && isNum(s[i]) ? acc + s[i] : acc, 0); },
  COUNTIF: ([rng, crit]) => { const t = critTest(crit); return flat([rng]).filter(t).length; },
};
const ALIAS = { SUMME: 'SUM', MITTELWERT: 'AVERAGE', ANZAHL: 'COUNT', ANZAHL2: 'COUNTA', WENN: 'IF', RUNDEN: 'ROUND', UND: 'AND', ODER: 'OR', NICHT: 'NOT', VERKETTEN: 'CONCAT', LÄNGE: 'LEN', GROSS: 'UPPER', KLEIN: 'LOWER', HEUTE: 'TODAY', WURZEL: 'SQRT', POTENZ: 'POWER', SUMMEWENN: 'SUMIF', ZÄHLENWENN: 'COUNTIF' };
class FErr { constructor(c) { this.code = c; } toString() { return this.code; } }
const err = c => { throw new FErr(c); };
const isNum = x => typeof x === 'number' && isFinite(x);
const num = x => { if (isNum(x)) return x; if (x === '' || x == null) return 0; if (typeof x === 'boolean') return +x; const n = toNum(x); return n == null ? err('#WERT!') : n; };
const truthy = x => typeof x === 'string' ? x !== '' && x.toUpperCase() !== 'FALSCH' && x.toUpperCase() !== 'FALSE' : !!x;
const flat = a => a.flat(Infinity);
function critTest(c) { const m = /^(<=|>=|<>|<|>|=)?(.*)$/.exec(String(c)); const op = m[1] || '=', v = toNum(m[2]) ?? m[2]; return x => { const xv = typeof v === 'number' ? (isNum(x) ? x : toNum(x)) : String(x); switch (op) { case '<': return xv < v; case '>': return xv > v; case '<=': return xv <= v; case '>=': return xv >= v; case '<>': return xv != v; default: return xv == v; } }; }
export function toNum(s) { if (typeof s === 'number') return s; s = String(s).trim(); if (!s) return null; if (/^-?\d{1,3}(\.\d{3})*(,\d+)?%?$|^-?\d+(,\d+)?%?$/.test(s)) { const pct = s.endsWith('%'); let n = parseFloat(s.replace('%', '').replace(/\./g, '').replace(',', '.')); return pct ? n / 100 : n; } if (/^-?\d*\.?\d+(e[+-]?\d+)?%?$/i.test(s)) { const pct = s.endsWith('%'); const n = parseFloat(s); return pct ? n / 100 : n; } return null; }
function tokenize(s) {
  const t = []; let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '"') { let j = i + 1, v = ''; while (j < s.length) { if (s[j] === '"' && s[j + 1] === '"') { v += '"'; j += 2; } else if (s[j] === '"') break; else v += s[j++]; } t.push({ t: 'str', v }); i = j + 1; continue; }
    let m = /^(\d+(?:[.,]\d+)?(?:e[+-]?\d+)?)%?/i.exec(s.slice(i)); if (m && !/[A-Z]/i.test(s[i - 1] || '')) { t.push({ t: 'num', v: parseFloat(m[1].replace(',', '.')) * (m[0].endsWith('%') ? .01 : 1) }); i += m[0].length; continue; }
    m = /^(?:'([^']+)'|([A-Za-zÄÖÜäöü_][\wÄÖÜäöü]*))!/.exec(s.slice(i)); if (m) { t.push({ t: 'sheet', v: m[1] || m[2] }); i += m[0].length; continue; }
    m = /^\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?(?![\w(])/i.exec(s.slice(i)); if (m) { t.push({ t: 'ref', v: m[0].toUpperCase().replace(/\$/g, '') }); i += m[0].length; continue; }
    m = /^[A-Za-zÄÖÜäöü][\wÄÖÜäöü.]*/.exec(s.slice(i)); if (m) { const up = m[0].toUpperCase(); if (up === 'WAHR' || up === 'TRUE') t.push({ t: 'bool', v: true }); else if (up === 'FALSCH' || up === 'FALSE') t.push({ t: 'bool', v: false }); else t.push({ t: 'fn', v: up }); i += m[0].length; continue; }
    m = /^(<=|>=|<>|[-+*/^&=<>(),;:])/.exec(s.slice(i)); if (m) { t.push({ t: 'op', v: m[0] }); i += m[0].length; continue; }
    err('#NAME?');
  }
  return t;
}
function evaluate(src, sh, stack) {
  const t = tokenize(src); let p = 0;
  const peek = () => t[p], next = () => t[p++], is = v => t[p]?.t === 'op' && t[p].v === v;
  const getCell = (shName, r, c) => { const s = shName ? book.sheets.find(x => x.name.toUpperCase() === shName.toUpperCase()) : sh; if (!s) err('#BEZUG!'); return value(s, r, c, stack); };
  const rangeVals = (shName, a, b) => { const A = parseRef(a), B = parseRef(b); const out = []; for (let r = Math.min(A.r, B.r); r <= Math.max(A.r, B.r); r++) { const row = []; for (let c = Math.min(A.c, B.c); c <= Math.max(A.c, B.c); c++) row.push(getCell(shName, r, c)); out.push(row); } return out; };
  const cmp = () => { let a = cat(); while (['=', '<>', '<', '>', '<=', '>='].some(is)) { const op = next().v, b = cat(); const x = isNum(a) && isNum(b) ? [a, b] : [String(a).toLowerCase(), String(b).toLowerCase()]; a = { '=': x[0] == x[1], '<>': x[0] != x[1], '<': x[0] < x[1], '>': x[0] > x[1], '<=': x[0] <= x[1], '>=': x[0] >= x[1] }[op]; } return a; };
  const cat = () => { let a = add(); while (is('&')) { next(); a = String(a ?? '') + String(add() ?? ''); } return a; };
  const add = () => { let a = mul(); while (is('+') || is('-')) { const op = next().v, b = mul(); a = op === '+' ? num(a) + num(b) : num(a) - num(b); } return a; };
  const mul = () => { let a = pow(); while (is('*') || is('/')) { const op = next().v, b = pow(); if (op === '/' && num(b) === 0) err('#DIV/0!'); a = op === '*' ? num(a) * num(b) : num(a) / num(b); } return a; };
  const pow = () => { let a = un(); while (is('^')) { next(); a = num(a) ** num(un()); } return a; };
  const un = () => { if (is('-')) { next(); return -num(un()); } if (is('+')) { next(); return num(un()); } return atom(); };
  const atom = () => {
    const k = next(); if (!k) err('#WERT!');
    if (k.t === 'num' || k.t === 'str' || k.t === 'bool') return k.v;
    if (k.t === 'op' && k.v === '(') { const v = cmp(); if (!is(')')) err('#WERT!'); next(); return v; }
    let shName = null, tk = k; if (k.t === 'sheet') { shName = k.v; tk = next(); }
    if (tk?.t === 'ref') { const [a, b] = tk.v.split(':'); if (b) return rangeVals(shName, a, b); const R = parseRef(a); return getCell(shName, R.r, R.c); }
    if (tk?.t === 'fn') {
      const name = ALIAS[tk.v] || tk.v; const f = FN[name]; if (!f || !is('(')) err('#NAME?'); next(); const args = [];
      if (!is(')')) { do { if (is(';') || is(',')) next(); args.push(cmp()); } while (is(';') || is(',')); }
      if (!is(')')) err('#WERT!'); next(); return f(args);
    }
    err('#WERT!');
  };
  const v = cmp(); if (p < t.length) err('#WERT!'); return Array.isArray(v) ? v[0]?.[0] ?? '' : v;
}
function value(sh, r, c, stack = new Set()) {
  const key = sh.name + '!' + ref(r, c); if (cache.has(key)) return cache.get(key);
  const v = raw(sh, r, c); let out;
  if (typeof v === 'string' && v.startsWith('=')) {
    if (stack.has(key)) return new FErr('#ZIRKEL!');
    stack.add(key);
    try { out = evaluate(v.slice(1), sh, stack); } catch (e) { out = e instanceof FErr ? e : new FErr('#FEHLER!'); }
    stack.delete(key);
    if (out instanceof FErr && stack.size) throw out;
  } else { const n = toNum(v); out = n ?? v; }
  cache.set(key, out); return out;
}
function display(sh, r, c) {
  const v = value(sh, r, c); const f = sh.cells[ref(r, c)]?.f || {};
  if (v instanceof FErr) return v.code; if (typeof v === 'boolean') return v ? 'WAHR' : 'FALSCH';
  if (isNum(v)) { if (f.fmt === 'eur') return v.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' }); if (f.fmt === 'pct') return (v * 100).toLocaleString('de-DE', { maximumFractionDigits: 2 }) + ' %'; if (f.fmt === 'd2') return v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return v.toLocaleString('de-DE', { maximumFractionDigits: 10 }); }
  return String(v ?? '');
}

// ---------- Oberfläche ----------
function mount(work, a) {
  api = a;
  work.innerHTML = `<div class="os-tools">
    <input class="inp" id="namebox" style="width:80px;font-family:var(--mono)" aria-label="Zellbezug">
    <span class="fx">fx</span><input class="inp" id="fbar" style="flex:1;min-width:200px;font-family:var(--mono)" aria-label="Formelleiste" placeholder="Wert oder =Formel, z. B. =SUMME(B2:B5)">
    <span class="sep"></span>
    <button class="tb" data-f="b" title="Fett (Strg+B)"><b>F</b></button><button class="tb" data-f="i" title="Kursiv (Strg+I)"><i>K</i></button>
    <select class="inp" id="fmt" style="width:118px" aria-label="Zahlenformat"><option value="">Standard</option><option value="d2">Zahl 0,00</option><option value="eur">Währung €</option><option value="pct">Prozent</option></select>
    <select class="inp" id="align" style="width:96px" aria-label="Ausrichtung"><option value="">Auto</option><option value="left">Links</option><option value="center">Mitte</option><option value="right">Rechts</option></select>
    <input type="color" id="bg" title="Füllfarbe" value="#ffffff" style="width:30px;height:28px;border:0;background:none">
    <span class="sep"></span>
    <button class="tb" id="sum" title="AutoSumme (Alt+=)">Σ</button><button class="tb" id="sortA" title="Aufsteigend sortieren">A→Z</button><button class="tb" id="sortZ" title="Absteigend sortieren">Z→A</button>
    <button class="tb" id="addrow" title="Zeile einfügen">+ Zeile</button><button class="tb" id="delrow" title="Zeile löschen">− Zeile</button>
  </div>
  <div class="canvas" id="gridwrap"><table id="grid" class="grid"></table></div>
  <div class="status"><div id="tabs" class="tabs"></div><span class="os-sp" style="flex:1"></span><span id="agg"></span></div>`;
  grid = $('#grid'); fbar = $('#fbar'); nameBox = $('#namebox'); tabs = $('#tabs');
  grid.addEventListener('mousedown', e => { const td = e.target.closest('td[data-r]'); if (!td || editing) return; e.preventDefault(); const r = +td.dataset.r, c = +td.dataset.c;
    if (e.shiftKey) { sel.r2 = r; sel.c2 = c; } else sel = { r, c, r2: r, c2: c }; paintSel();
    const move = ev => { const t = ev.target.closest?.('td[data-r]'); if (t) { sel.r2 = +t.dataset.r; sel.c2 = +t.dataset.c; paintSel(); } };
    const up = () => { removeEventListener('mouseover', move); removeEventListener('mouseup', up); }; addEventListener('mouseover', move); addEventListener('mouseup', up); });
  grid.addEventListener('dblclick', e => { const td = e.target.closest('td[data-r]'); if (td) startEdit(); });
  grid.addEventListener('mousedown', e => { const th = e.target.closest('th[data-col]'); if (th) { const c = +th.dataset.col; sel = { r: 0, c, r2: ROWS - 1, c2: c }; paintSel(); } const rh = e.target.closest('th[data-row]'); if (rh) { const r = +rh.dataset.row; sel = { r, c: 0, r2: r, c2: COLS - 1 }; paintSel(); } });
  document.addEventListener('keydown', onKey);
  fbar.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); setCell(sel.r, sel.c, fbar.value); move(1, 0); grid.focus(); } if (e.key === 'Escape') { fbar.value = raw(sheet(), sel.r, sel.c); } });
  nameBox.addEventListener('keydown', e => { if (e.key === 'Enter') { const [a, b] = nameBox.value.split(':'); const A = parseRef(a), B = b ? parseRef(b) : A; if (A && B) { sel = { r: A.r, c: A.c, r2: B.r, c2: B.c }; paintSel(); } } });
  $$('.tb[data-f]').forEach(b => b.onclick = () => toggleFmt(b.dataset.f));
  $('#fmt').onchange = e => applyFmt({ fmt: e.target.value || undefined }); $('#align').onchange = e => applyFmt({ al: e.target.value || undefined }); $('#bg').onchange = e => applyFmt({ bg: e.target.value === '#ffffff' ? undefined : e.target.value });
  $('#sum').onclick = autoSum; $('#sortA').onclick = () => sortSel(1); $('#sortZ').onclick = () => sortSel(-1); $('#addrow').onclick = () => shiftRows(sel.r, 1); $('#delrow').onclick = () => shiftRows(sel.r, -1);
  grid.tabIndex = 0;
  document.addEventListener('copy', e => { if (editing || document.activeElement !== grid && !grid.contains(document.activeElement) && document.activeElement !== document.body) return; e.preventDefault(); e.clipboardData.setData('text/plain', selRows().map(r => r.map(([rr, cc]) => display(sheet(), rr, cc)).join('\t')).join('\n')); });
  document.addEventListener('paste', e => { if (editing || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return; e.preventDefault(); const txt = e.clipboardData.getData('text/plain'); pasteTSV(txt); });
}
const R0 = () => Math.min(sel.r, sel.r2), R1 = () => Math.max(sel.r, sel.r2), C0 = () => Math.min(sel.c, sel.c2), C1 = () => Math.max(sel.c, sel.c2);
const selRows = () => { const o = []; for (let r = R0(); r <= R1(); r++) { const row = []; for (let c = C0(); c <= C1(); c++) row.push([r, c]); o.push(row); } return o; };
function render() {
  cache.clear(); const sh = sheet();
  let h = `<thead><tr><th class="corner"></th>${Array.from({ length: COLS }, (_, c) => `<th data-col="${c}" style="width:${sh.w?.[c] || 96}px">${colName(c)}</th>`).join('')}</tr></thead><tbody>`;
  for (let r = 0; r < ROWS; r++) {
    h += `<tr><th data-row="${r}">${r + 1}</th>`;
    for (let c = 0; c < COLS; c++) { const cell = sh.cells[ref(r, c)]; const f = cell?.f || {}; const v = cell ? value(sh, r, c) : ''; const d = cell ? display(sh, r, c) : '';
      const al = f.al || (isNum(v) ? 'right' : v instanceof FErr ? 'center' : 'left');
      h += `<td data-r="${r}" data-c="${c}" style="text-align:${al};${f.b ? 'font-weight:700;' : ''}${f.i ? 'font-style:italic;' : ''}${f.bg ? `background:${f.bg};` : ''}"${v instanceof FErr ? ' class="err"' : ''}>${esc(d)}</td>`; }
    h += '</tr>';
  }
  grid.innerHTML = h + '</tbody>'; paintSel(); renderTabs();
}
function paintSel() {
  $$('td.sel,td.anchor', grid).forEach(t => t.classList.remove('sel', 'anchor'));
  for (let r = R0(); r <= R1(); r++) for (let c = C0(); c <= C1(); c++) grid.rows[r + 1]?.cells[c + 1]?.classList.add('sel');
  const a = grid.rows[sel.r + 1]?.cells[sel.c + 1]; a?.classList.add('anchor'); a?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  nameBox.value = R0() === R1() && C0() === C1() ? ref(sel.r, sel.c) : `${ref(R0(), C0())}:${ref(R1(), C1())}`;
  fbar.value = raw(sheet(), sel.r, sel.c);
  const f = sheet().cells[ref(sel.r, sel.c)]?.f || {}; $('#fmt').value = f.fmt || ''; $('#align').value = f.al || '';
  const nums = selRows().flat().map(([r, c]) => value(sheet(), r, c)).filter(isNum);
  $('#agg').textContent = nums.length > 1 ? `Summe: ${nums.reduce((s, x) => s + x, 0).toLocaleString('de-DE')} · Mittelwert: ${(nums.reduce((s, x) => s + x, 0) / nums.length).toLocaleString('de-DE', { maximumFractionDigits: 4 })} · Anzahl: ${nums.length}` : '';
}
function renderTabs() {
  tabs.innerHTML = book.sheets.map((s, i) => `<button class="tab${i === cur ? ' on' : ''}" data-i="${i}">${esc(s.name)}</button>`).join('') + '<button class="tab add" title="Blatt hinzufügen">+</button>';
  $$('.tab[data-i]', tabs).forEach(b => { b.onclick = () => { cur = +b.dataset.i; sel = { r: 0, c: 0, r2: 0, c2: 0 }; render(); }; b.ondblclick = async () => { const n = await (await import('../../shared/core.js')).ask('Blatt umbenennen', 'Name', book.sheets[+b.dataset.i].name); if (n) { book.sheets[+b.dataset.i].name = n; api.commit('Blatt'); renderTabs(); } }; });
  $('.tab.add', tabs).onclick = () => { book.sheets.push({ name: `Blatt${book.sheets.length + 1}`, cells: {} }); cur = book.sheets.length - 1; api.commit('Blatt'); render(); };
}
function setCell(r, c, v, f) {
  const sh = sheet(), k = ref(r, c); const old = sh.cells[k];
  if ((old?.v ?? '') === v && !f) return;
  if (v === '' && !old?.f) delete sh.cells[k]; else sh.cells[k] = { ...old, v };
  api.commit('Zelle'); render();
}
function startEdit(initial) {
  const td = grid.rows[sel.r + 1].cells[sel.c + 1]; editing = { r: sel.r, c: sel.c };
  const inp = document.createElement('input'); inp.className = 'celled'; inp.value = initial ?? raw(sheet(), sel.r, sel.c);
  td.textContent = ''; td.appendChild(inp); inp.focus(); if (initial == null) inp.select();
  inp.oninput = () => fbar.value = inp.value;
  inp.onkeydown = e => {
    if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); finish(true); move(e.key === 'Tab' ? 0 : (e.shiftKey ? -1 : 1), e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : 0); }
    else if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
    else if (e.key === 'F4') { e.preventDefault(); inp.value = inp.value.replace(/(\$?)([A-Z]+)(\$?)(\d+)(?!.*[A-Z]+\d)/, (m, a, b, c, d) => a && c ? `${b}${d}` : `$${b}$${d}`); }
  };
  inp.onblur = () => editing && finish(true);
  const finish = save => { const v = inp.value; editing = null; if (save) setCell(sel.r, sel.c, v); else render(); grid.focus(); };
}
function move(dr, dc) { sel.r = Math.max(0, Math.min(ROWS - 1, sel.r + dr)); sel.c = Math.max(0, Math.min(COLS - 1, sel.c + dc)); sel.r2 = sel.r; sel.c2 = sel.c; paintSel(); }
function onKey(e) {
  if (!document.body.dataset.doc || editing || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || document.querySelector('.os-dlg')) return;
  const k = e.key;
  if (k === 'F2') { e.preventDefault(); return startEdit(); }
  if (k === 'Enter') { e.preventDefault(); return move(e.shiftKey ? -1 : 1, 0); }
  if (k === 'Tab') { e.preventDefault(); return move(0, e.shiftKey ? -1 : 1); }
  if (k.startsWith('Arrow')) { e.preventDefault(); const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
    if (e.shiftKey) { sel.r2 = Math.max(0, Math.min(ROWS - 1, sel.r2 + d[0])); sel.c2 = Math.max(0, Math.min(COLS - 1, sel.c2 + d[1])); paintSel(); } else move(...d); return; }
  if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); selRows().flat().forEach(([r, c]) => { const x = sheet().cells[ref(r, c)]; if (x) { if (x.f) x.v = ''; else delete sheet().cells[ref(r, c)]; } }); api.commit('Löschen'); return render(); }
  if (e.altKey && (k === '=' || k === '0' && e.shiftKey)) { e.preventDefault(); return autoSum(); }
  if (mod(e) && k.toLowerCase() === 'b') { e.preventDefault(); return toggleFmt('b'); }
  if (mod(e) && k.toLowerCase() === 'i') { e.preventDefault(); return toggleFmt('i'); }
  if (mod(e) && k.toLowerCase() === 'a') { e.preventDefault(); sel = { r: 0, c: 0, r2: ROWS - 1, c2: COLS - 1 }; return paintSel(); }
  if (k.length === 1 && !mod(e) && !e.altKey) { e.preventDefault(); startEdit(k); }
}
function applyFmt(p) { for (const [r, c] of selRows().flat()) { const k = ref(r, c); const x = sheet().cells[k] || (sheet().cells[k] = { v: '' }); x.f = { ...x.f, ...p }; for (const q in x.f) if (x.f[q] === undefined) delete x.f[q]; } api.commit('Format'); render(); }
function toggleFmt(key) { const on = sheet().cells[ref(sel.r, sel.c)]?.f?.[key]; applyFmt({ [key]: on ? undefined : true }); }
function autoSum() {
  let r = sel.r - 1; while (r >= 0 && isNum(value(sheet(), r, sel.c))) r--;
  if (r === sel.r - 1) { let c = sel.c - 1; while (c >= 0 && isNum(value(sheet(), sel.r, c))) c--; if (c === sel.c - 1) return toast('Keine Zahlen oberhalb oder links'); setCell(sel.r, sel.c, `=SUMME(${ref(sel.r, c + 1)}:${ref(sel.r, sel.c - 1)})`); return; }
  setCell(sel.r, sel.c, `=SUMME(${ref(r + 1, sel.c)}:${ref(sel.r - 1, sel.c)})`);
}
function sortSel(dir) {
  const sh = sheet(); let r0 = R0(), r1 = R1(); if (r0 === r1) { r0 = 1; r1 = ROWS - 1; while (r1 > 0 && ![...Array(COLS).keys()].some(c => sh.cells[ref(r1, c)])) r1--; }
  const rows = []; for (let r = r0; r <= r1; r++) rows.push(Array.from({ length: COLS }, (_, c) => sh.cells[ref(r, c)]));
  const key = row => { const v = row[sel.c]?.v ?? ''; const n = toNum(v); return n ?? String(v).toLowerCase(); };
  rows.sort((a, b) => { const x = key(a), y = key(b); if (x === '' && y !== '') return 1; if (y === '' && x !== '') return -1; return (x > y ? 1 : x < y ? -1 : 0) * dir; });
  rows.forEach((row, i) => row.forEach((cell, c) => { const k = ref(r0 + i, c); if (cell) sh.cells[k] = cell; else delete sh.cells[k]; }));
  api.commit('Sortieren'); render(); toast(`Zeilen ${r0 + 1}–${r1 + 1} nach Spalte ${colName(sel.c)} sortiert`);
}
function shiftRows(at, d) {
  const sh = sheet(); const next = {};
  for (const [k, v] of Object.entries(sh.cells)) { const p = parseRef(k); if (d < 0 && p.r === at) continue; const nr = p.r >= at + (d < 0 ? 1 : 0) ? p.r + d : p.r; if (nr >= 0 && nr < ROWS) next[ref(nr, p.c)] = v; }
  sh.cells = next; api.commit(d > 0 ? 'Zeile einfügen' : 'Zeile löschen'); render();
}
function pasteTSV(txt) { const rows = txt.replace(/\r/g, '').replace(/\n$/, '').split('\n').map(l => l.split('\t')); rows.forEach((row, i) => row.forEach((v, j) => { const r = sel.r + i, c = sel.c + j; if (r < ROWS && c < COLS) { if (v === '') delete sheet().cells[ref(r, c)]; else sheet().cells[ref(r, c)] = { ...sheet().cells[ref(r, c)], v }; } })); api.commit('Einfügen'); render(); }

// ---------- Dateiformate ----------
export function parseCSV(text, delim) {
  text = text.replace(/^\uFEFF/, ''); if (!delim) { const first = text.split('\n')[0]; delim = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0]; }
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) { const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (ch === '"') q = false; else f += ch; }
    else if (ch === '"') q = true; else if (ch === delim) { row.push(f); f = ''; } else if (ch === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; } else f += ch; }
  if (f || row.length) { row.push(f); rows.push(row); } return rows;
}
const gridToCells = rows => { const cells = {}; rows.forEach((row, r) => row.forEach((v, c) => { if (v !== '' && r < 10000 && c < COLS) cells[ref(r, c)] = { v }; })); return cells; };
function usedRange(sh) { let mr = -1, mc = -1; for (const k of Object.keys(sh.cells)) { const p = parseRef(k); mr = Math.max(mr, p.r); mc = Math.max(mc, p.c); } return { mr, mc }; }
function toCSV(sh, delim = ';') { cache.clear(); const { mr, mc } = usedRange(sh); const lines = []; for (let r = 0; r <= mr; r++) { const row = []; for (let c = 0; c <= mc; c++) { const v = value(sh, r, c); let s = v instanceof FErr ? v.code : isNum(v) ? String(v).replace('.', delim === ';' ? ',' : '.') : String(v ?? ''); if (/[";\n,\t]/.test(s)) s = `"${s.replace(/"/g, '""')}"`; row.push(s); } lines.push(row.join(delim)); } return '\uFEFF' + lines.join('\r\n'); }
function toXlsx(bk) {
  cache.clear(); const ss = [], ssi = new Map(); const si = s => { if (!ssi.has(s)) { ssi.set(s, ss.length); ss.push(s); } return ssi.get(s); };
  const styles = [{}]; const styleIdx = f => { const key = JSON.stringify({ b: f?.b, i: f?.i, fmt: f?.fmt }); let i = styles.findIndex(s => JSON.stringify({ b: s.b, i: s.i, fmt: s.fmt }) === key); if (i < 0) { styles.push(f); i = styles.length - 1; } return i; };
  const sheetsXml = bk.sheets.map(sh => { const { mr } = usedRange(sh); let rows = ''; for (let r = 0; r <= mr; r++) { let cs = ''; for (let c = 0; c < COLS; c++) { const cell = sh.cells[ref(r, c)]; if (!cell) continue; const v = value(sh, r, c); const s = cell.f ? ` s="${styleIdx(cell.f)}"` : ''; const fx = typeof cell.v === 'string' && cell.v.startsWith('=') ? `<f>${xml(cell.v.slice(1).replace(/;/g, ','))}</f>` : '';
        if (isNum(v)) cs += `<c r="${ref(r, c)}"${s}>${fx}<v>${v}</v></c>`; else if (typeof v === 'boolean') cs += `<c r="${ref(r, c)}"${s} t="b">${fx}<v>${+v}</v></c>`; else if (v instanceof FErr) cs += `<c r="${ref(r, c)}"${s} t="e">${fx}<v>#VALUE!</v></c>`; else if (fx) cs += `<c r="${ref(r, c)}"${s} t="str">${fx}<v>${xml(v)}</v></c>`; else if (v !== '') cs += `<c r="${ref(r, c)}"${s} t="s"><v>${si(String(v))}</v></c>`; }
        if (cs) rows += `<row r="${r + 1}">${cs}</row>`; }
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`; });
  const numFmt = f => f?.fmt === 'eur' ? 164 : f?.fmt === 'pct' ? 10 : f?.fmt === 'd2' ? 4 : 0;
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/></numFmts><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><i/><sz val="11"/><name val="Calibri"/></font><font><b/><i/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="${styles.length}">${styles.map(s => `<xf numFmtId="${numFmt(s)}" fontId="${(s?.b ? 1 : 0) + (s?.i ? 2 : 0)}" fillId="0" borderId="0" applyFont="1" applyNumberFormat="1"/>`).join('')}</cellXfs></styleSheet>`;
  const files = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>${bk.sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${bk.sheets.map((s, i) => `<sheet name="${xml(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr fullCalcOnLoad="1"/></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${bk.sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${bk.sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId${bk.sheets.length + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>` },
    ...sheetsXml.map((d, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: d })),
  ];
  files.push({ name: 'xl/styles.xml', data: stylesXml }, { name: 'xl/sharedStrings.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${ss.length}" uniqueCount="${ss.length}">${ss.map(s => `<si><t xml:space="preserve">${xml(s)}</t></si>`).join('')}</sst>` });
  return zip(files);
}
async function fromXlsx(buf) {
  const z = await unzip(buf); const dec = async n => z[n] ? new TextDecoder().decode(await z[n]()) : null; const P = s => new DOMParser().parseFromString(s, 'application/xml');
  const ssx = await dec('xl/sharedStrings.xml'); const ss = ssx ? [...P(ssx).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const wb = P(await dec('xl/workbook.xml')); const rels = P(await dec('xl/_rels/workbook.xml.rels'));
  const target = id => [...rels.getElementsByTagName('Relationship')].find(r => r.getAttribute('Id') === id)?.getAttribute('Target');
  const sheets = [];
  for (const s of wb.getElementsByTagName('sheet')) {
    const rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'); let t = target(rid) || ''; t = t.replace(/^\/?xl\//, ''); const x = await dec('xl/' + t); if (!x) continue;
    const cells = {};
    for (const c of P(x).getElementsByTagName('c')) {
      const r = c.getAttribute('r'), ty = c.getAttribute('t'); const f = c.getElementsByTagName('f')[0]?.textContent; const v = c.getElementsByTagName('v')[0]?.textContent; const is = c.getElementsByTagName('is')[0];
      let val = f ? '=' + f.replace(/,/g, ';') : ty === 's' ? ss[+v] : ty === 'inlineStr' ? is?.textContent : ty === 'b' ? (v === '1' ? 'WAHR' : 'FALSCH') : v != null ? String(v).replace('.', ',') : '';
      if (val !== '' && val != null && parseRef(r).c < COLS) cells[r] = { v: val };
    }
    sheets.push({ name: s.getAttribute('name'), cells });
  }
  return { sheets: sheets.length ? sheets : [{ name: 'Blatt1', cells: {} }] };
}
const SAMPLE = () => { const rows = [['Monat', 'Umsatz', 'Kosten', 'Gewinn', 'Marge'], ['Januar', '12400', '8100'], ['Februar', '13900', '8600'], ['März', '15100', '9050'], ['April', '14300', '8800'], ['Mai', '16850', '9900'], ['Juni', '18200', '10400']];
  const cells = gridToCells(rows); for (let r = 2; r <= 7; r++) { cells['D' + r] = { v: `=B${r}-C${r}`, f: { fmt: 'eur' } }; cells['E' + r] = { v: `=WENN(B${r}>0;D${r}/B${r};0)`, f: { fmt: 'pct' } }; cells['B' + r].f = { fmt: 'eur' }; cells['C' + r].f = { fmt: 'eur' }; }
  cells.A9 = { v: 'Summe', f: { b: true } }; cells.B9 = { v: '=SUMME(B2:B7)', f: { b: true, fmt: 'eur' } }; cells.C9 = { v: '=SUMME(C2:C7)', f: { b: true, fmt: 'eur' } }; cells.D9 = { v: '=SUMME(D2:D7)', f: { b: true, fmt: 'eur' } }; cells.E9 = { v: '=D9/B9', f: { b: true, fmt: 'pct' } };
  cells.A10 = { v: 'Mittelwert' }; cells.B10 = { v: '=MITTELWERT(B2:B7)', f: { fmt: 'eur' } }; cells.A11 = { v: 'Bester Monat' }; cells.B11 = { v: '=MAX(D2:D7)', f: { fmt: 'eur' } };
  ['A1', 'B1', 'C1', 'D1', 'E1'].forEach(k => cells[k].f = { b: true, bg: '#e6f4ea' }); return { sheets: [{ name: 'Halbjahr', cells }, { name: 'Notizen', cells: { A1: { v: 'Quelle: Beispielzahlen' }, A2: { v: 'Gesamtgewinn' }, B2: { v: '=Halbjahr!D9', f: { fmt: 'eur' } } } }] }; };

createApp({
  id: 'opensheets', name: 'OpenSheets', icon: '../../shared/icons/OpenSheets.svg', accent: '#0f9d58', sampleName: 'Halbjahresbilanz',
  tagline: 'Rechnen, sortieren und auswerten. Formeln wie =SUMME(B2:B7) funktionieren auf Deutsch und Englisch.',
  empty: () => ({ sheets: [{ name: 'Blatt1', cells: {} }] }), sample: SAMPLE,
  mount, load(d) { book = d; cur = Math.min(cur, book.sheets.length - 1); render(); }, get: () => book,
  imports: [
    { label: 'CSV oder TSV (.csv, .tsv, .txt)', accept: '.csv,.tsv,.txt', run: async f => ({ sheets: [{ name: f.name.replace(/\.[^.]+$/, '').slice(0, 31), cells: gridToCells(parseCSV(await readText(f), f.name.endsWith('.tsv') ? '\t' : undefined)) }] }) },
    { label: 'Excel-Arbeitsmappe (.xlsx)', accept: '.xlsx', run: async f => fromXlsx(await readBuf(f)) },
    { label: 'JSON-Liste (.json)', accept: '.json', run: async f => { const j = JSON.parse(await readText(f)); const arr = Array.isArray(j) ? j : Object.values(j).find(Array.isArray) || []; const keys = [...new Set(arr.flatMap(o => Object.keys(o || {})))]; return { sheets: [{ name: 'JSON', cells: gridToCells([keys, ...arr.map(o => keys.map(k => o?.[k] == null ? '' : typeof o[k] === 'object' ? JSON.stringify(o[k]) : String(o[k])))]) }] }; } },
  ],
  exports: [
    { label: 'Excel (.xlsx)', ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', run: d => toXlsx(d) },
    { label: 'CSV, Semikolon (.csv)', ext: 'csv', mime: 'text/csv', run: () => toCSV(sheet(), ';') },
    { label: 'JSON-Liste (.json)', ext: 'json', mime: 'application/json', run: () => { cache.clear(); const sh = sheet(); const { mr, mc } = usedRange(sh); const keys = Array.from({ length: mc + 1 }, (_, c) => String(display(sh, 0, c) || colName(c))); const out = []; for (let r = 1; r <= mr; r++) { const o = {}; keys.forEach((k, c) => { const v = value(sh, r, c); o[k] = v instanceof FErr ? v.code : v; }); out.push(o); } return JSON.stringify(out, null, 2); } },
  ],
});
