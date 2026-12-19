// OpenForms · Formulare bauen (Fragetypen, Pflicht, Verzweigung), Vorschau ausfüllen, Antworten lokal sammeln und auswerten; Export CSV/XLSX/HTML/JSON.
import { createApp, $, $$, esc, ic, uid, zip, xml, readText, toast, dialog, clone } from '../../shared/core.js';

const TYPES = { short: 'Kurzantwort', long: 'Absatz', single: 'Einzelauswahl', multi: 'Mehrfachauswahl', dropdown: 'Dropdown', rating: 'Bewertung (1–5)', nps: 'Weiterempfehlung (0–10)', date: 'Datum', number: 'Zahl', email: 'E-Mail' };
let form, api, view = 'edit', selQ = null;
const hasOpts = t => ['single', 'multi', 'dropdown'].includes(t);
const newQ = (type = 'single') => ({ id: uid(), type, title: 'Neue Frage', help: '', required: false, options: hasOpts(type) ? ['Option 1', 'Option 2'] : [], branch: {} });

function mount(work, a) {
  api = a;
  work.innerHTML = `<div class="os-tools"><div class="seg" role="tablist"><button class="tb on" data-v="edit" role="tab">Fragen</button><button class="tb" data-v="preview" role="tab">Vorschau ausfüllen</button><button class="tb" data-v="results" role="tab">Antworten <span class="pill" id="cnt">0</span></button></div>
    <span style="flex:1"></span><select class="inp" id="qtype" style="width:190px" aria-label="Fragetyp">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><button class="os-btn" id="addq">${ic('plus')} Frage</button></div>
    <div class="canvas" id="fc"></div>`;
  $$('[data-v]').forEach(b => b.onclick = () => { view = b.dataset.v; $$('[data-v]').forEach(x => x.classList.toggle('on', x === b)); render(); });
  $('#addq').onclick = () => { const q = newQ($('#qtype').value); const i = form.questions.findIndex(x => x.id === selQ); form.questions.splice(i < 0 ? form.questions.length : i + 1, 0, q); selQ = q.id; api.commit('Frage'); render(); setTimeout(() => $(`[data-q="${q.id}"] .qt`)?.select(), 30); };
}
function render() {
  $('#cnt').textContent = form.responses.length;
  const c = $('#fc'); c.innerHTML = view === 'edit' ? editHTML() : view === 'preview' ? fillHTML() : resultsHTML();
  view === 'edit' ? bindEdit() : view === 'preview' ? bindFill() : bindResults();
}
function editHTML() {
  return `<div class="fwrap"><div class="card head"><input class="ft" id="ftitle" value="${esc(form.title)}" aria-label="Formulartitel"><textarea class="fd" id="fdesc" rows="2" placeholder="Beschreibung">${esc(form.desc)}</textarea>
    <div class="row"><label><input type="checkbox" id="anon" ${form.anonymous ? 'checked' : ''}> Anonym (keine Namen erfassen)</label><label><input type="checkbox" id="shuffle" ${form.shuffle ? 'checked' : ''}> Optionen mischen</label></div></div>
    ${form.questions.map((q, i) => `<div class="card q${q.id === selQ ? ' on' : ''}" data-q="${q.id}">
      <div class="row"><span class="num">${i + 1}</span><input class="qt" value="${esc(q.title)}" aria-label="Fragetext"><select class="inp qtype" style="width:180px">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}"${k === q.type ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
      <input class="qh" value="${esc(q.help)}" placeholder="Hinweis (optional)">
      ${hasOpts(q.type) ? `<div class="opts">${q.options.map((o, j) => `<div class="opt"><span class="dot ${q.type}"></span><input value="${esc(o)}" data-o="${j}"><select data-b="${j}" class="inp" style="width:170px" title="Verzweigung"><option value="">→ nächste Frage</option>${form.questions.slice(i + 1).map((t, k) => `<option value="${t.id}"${q.branch?.[o] === t.id ? ' selected' : ''}>→ Frage ${i + k + 2}</option>`).join('')}<option value="end"${q.branch?.[o] === 'end' ? ' selected' : ''}>→ Formular beenden</option></select><button class="tb" data-x="${j}" title="Option entfernen">${ic('x')}</button></div>`).join('')}<button class="tb addopt">${ic('plus')} Option</button></div>` : `<div class="mute" style="margin:6px 0">${{ short: 'Kurzer Text', long: 'Längerer Text', rating: '★★★★★', nps: '0 … 10', date: 'TT.MM.JJJJ', number: 'Zahl', email: 'name@beispiel.de' }[q.type]}</div>`}
      <div class="row foot"><label><input type="checkbox" class="req" ${q.required ? 'checked' : ''}> Pflichtfeld</label><span style="flex:1"></span><button class="tb up" title="Nach oben">↑</button><button class="tb down" title="Nach unten">↓</button><button class="tb dup" title="Duplizieren">${ic('copy')}</button><button class="tb del" title="Löschen">${ic('trash')}</button></div></div>`).join('')}
    ${form.questions.length ? '' : '<p class="mute" style="text-align:center">Noch keine Fragen. Typ oben wählen und „Frage“ drücken.</p>'}</div>`;
}
function bindEdit() {
  $('#ftitle').oninput = e => { form.title = e.target.value; api.typing(); }; $('#fdesc').oninput = e => { form.desc = e.target.value; api.typing(); };
  $('#anon').onchange = e => { form.anonymous = e.target.checked; api.commit('Einstellung'); }; $('#shuffle').onchange = e => { form.shuffle = e.target.checked; api.commit('Einstellung'); };
  $$('.card.q').forEach(card => {
    const q = form.questions.find(x => x.id === card.dataset.q); const i = form.questions.indexOf(q);
    card.onfocusin = () => { if (selQ !== q.id) { selQ = q.id; $$('.card.q').forEach(c => c.classList.toggle('on', c === card)); } };
    $('.qt', card).oninput = e => { q.title = e.target.value; api.typing(); }; $('.qh', card).oninput = e => { q.help = e.target.value; api.typing(); };
    $('.qtype', card).onchange = e => { q.type = e.target.value; if (hasOpts(q.type) && !q.options.length) q.options = ['Option 1', 'Option 2']; api.commit('Typ'); render(); };
    $('.req', card).onchange = e => { q.required = e.target.checked; api.commit('Pflicht'); };
    $$('[data-o]', card).forEach(inp => inp.oninput = () => { const old = q.options[+inp.dataset.o]; q.options[+inp.dataset.o] = inp.value; if (q.branch?.[old]) { q.branch[inp.value] = q.branch[old]; delete q.branch[old]; } api.typing(); });
    $$('[data-b]', card).forEach(s => s.onchange = () => { const o = q.options[+s.dataset.b]; q.branch ||= {}; if (s.value) q.branch[o] = s.value; else delete q.branch[o]; api.commit('Verzweigung'); });
    $$('[data-x]', card).forEach(b => b.onclick = () => { q.options.splice(+b.dataset.x, 1); api.commit('Option'); render(); });
    $('.addopt', card)?.addEventListener('click', () => { q.options.push(`Option ${q.options.length + 1}`); api.commit('Option'); render(); });
    $('.up', card).onclick = () => { if (i > 0) { form.questions.splice(i - 1, 0, form.questions.splice(i, 1)[0]); api.commit('Reihenfolge'); render(); } };
    $('.down', card).onclick = () => { if (i < form.questions.length - 1) { form.questions.splice(i + 1, 0, form.questions.splice(i, 1)[0]); api.commit('Reihenfolge'); render(); } };
    $('.dup', card).onclick = () => { const c = { ...clone(q), id: uid() }; form.questions.splice(i + 1, 0, c); api.commit('Duplizieren'); render(); };
    $('.del', card).onclick = () => { form.questions.splice(i, 1); api.commit('Löschen'); render(); };
  });
}
// ---------- Ausfüllen (auch im HTML-Export wiederverwendet) ----------
const shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
function fieldHTML(q) {
  const n = `q_${q.id}`, opts = form.shuffle ? shuffle(q.options) : q.options;
  switch (q.type) {
    case 'short': return `<input class="inp" name="${n}">`; case 'email': return `<input class="inp" type="email" name="${n}">`; case 'number': return `<input class="inp" type="number" step="any" name="${n}">`;
    case 'date': return `<input class="inp" type="date" name="${n}" style="width:200px">`; case 'long': return `<textarea class="inp" name="${n}" rows="4" style="height:auto"></textarea>`;
    case 'single': return opts.map(o => `<label class="ch"><input type="radio" name="${n}" value="${esc(o)}"> ${esc(o)}</label>`).join('');
    case 'multi': return opts.map(o => `<label class="ch"><input type="checkbox" name="${n}" value="${esc(o)}"> ${esc(o)}</label>`).join('');
    case 'dropdown': return `<select class="inp" name="${n}" style="width:auto"><option value="">Bitte wählen</option>${opts.map(o => `<option>${esc(o)}</option>`).join('')}</select>`;
    case 'rating': return `<div class="scale">${[1, 2, 3, 4, 5].map(v => `<label><input type="radio" name="${n}" value="${v}"><span>${'★'.repeat(v)}</span></label>`).join('')}</div>`;
    case 'nps': return `<div class="scale nps">${Array.from({ length: 11 }, (_, v) => `<label><input type="radio" name="${n}" value="${v}"><span>${v}</span></label>`).join('')}</div><div class="mute" style="display:flex;justify-content:space-between"><span>unwahrscheinlich</span><span>sehr wahrscheinlich</span></div>`;
  }
}
function fillHTML() {
  return `<div class="fwrap"><form class="card fill" id="fill" novalidate><h1>${esc(form.title)}</h1><p class="mute">${esc(form.desc)}</p>
    ${form.anonymous ? '' : '<div class="fq"><label class="ql">Ihr Name <span class="mute">(optional)</span></label><input class="inp" name="__name"></div>'}
    ${form.questions.map((q, i) => `<div class="fq" data-fq="${q.id}"><label class="ql">${i + 1}. ${esc(q.title)}${q.required ? ' <span class="req">*</span>' : ''}</label>${q.help ? `<div class="mute">${esc(q.help)}</div>` : ''}${fieldHTML(q)}<div class="err"></div></div>`).join('')}
    <button class="os-btn pri" type="submit">Absenden</button></form><p class="mute" style="text-align:center">Antworten werden nur lokal in diesem Dokument gespeichert.</p></div>`;
}
function answers(f) { const fd = new FormData(f); const a = {}; for (const q of form.questions) { const v = fd.getAll(`q_${q.id}`).filter(x => x !== ''); a[q.id] = q.type === 'multi' ? v : v[0] ?? ''; } return { a, name: fd.get('__name') || '' }; }
function visible(a) { const vis = new Set(); let i = 0; while (i < form.questions.length) { const q = form.questions[i]; vis.add(q.id); const t = hasOpts(q.type) && q.type !== 'multi' ? q.branch?.[a[q.id]] : null; if (t === 'end') break; if (t) { const j = form.questions.findIndex(x => x.id === t); i = j > i ? j : i + 1; } else i++; } return vis; }
function bindFill() {
  const f = $('#fill');
  const upd = () => { const { a } = answers(f); const vis = visible(a); $$('[data-fq]', f).forEach(d => d.hidden = !vis.has(d.dataset.fq)); };
  f.oninput = upd; f.onchange = upd; upd();
  f.onsubmit = e => {
    e.preventDefault(); const { a, name } = answers(f); const vis = visible(a); let ok = true;
    for (const q of form.questions) { const box = $(`[data-fq="${q.id}"] .err`, f); box.textContent = ''; if (!vis.has(q.id)) { delete a[q.id]; continue; } const v = a[q.id];
      if (q.required && (v === '' || (Array.isArray(v) && !v.length))) { box.textContent = 'Bitte beantworten.'; ok = false; }
      else if (q.type === 'email' && v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { box.textContent = 'Keine gültige E-Mail-Adresse.'; ok = false; } }
    if (!ok) { $('.err:not(:empty)', f)?.closest('.fq').scrollIntoView({ block: 'center' }); return; }
    form.responses.push({ id: form.responses.length + 1, t: new Date().toISOString(), name: form.anonymous ? '' : name, a }); api.commit('Antwort'); toast('Antwort gespeichert'); render();
  };
}
function resultsHTML() {
  const R = form.responses; if (!R.length) return `<div class="fwrap"><div class="card"><h2>Noch keine Antworten</h2><p class="mute">In „Vorschau ausfüllen“ testen oder das Formular als HTML exportieren und Antworten als JSON zurück importieren.</p></div></div>`;
  return `<div class="fwrap"><div class="card"><h2>${R.length} Antwort${R.length === 1 ? '' : 'en'}</h2><p class="mute">Zuletzt: ${new Date(R.at(-1).t).toLocaleString('de-DE')}</p><button class="os-btn" id="clear">${ic('trash')} Alle Antworten löschen</button></div>
    ${form.questions.map((q, i) => { const vals = R.map(r => r.a[q.id]).filter(v => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length));
      let body;
      if (hasOpts(q.type)) { const cnt = Object.fromEntries(q.options.map(o => [o, 0])); vals.flat().forEach(v => cnt[v] = (cnt[v] || 0) + 1); const max = Math.max(1, ...Object.values(cnt));
        body = Object.entries(cnt).map(([o, n]) => `<div class="bar"><span>${esc(o)}</span><div><i style="width:${n / max * 100}%"></i></div><b>${n}</b></div>`).join(''); }
      else if (q.type === 'rating' || q.type === 'nps' || q.type === 'number') { const nums = vals.map(Number).filter(n => !isNaN(n)); const avg = nums.length ? nums.reduce((s, x) => s + x, 0) / nums.length : 0;
        let extra = ''; if (q.type === 'nps' && nums.length) { const pro = nums.filter(n => n >= 9).length, det = nums.filter(n => n <= 6).length; extra = ` · NPS ${Math.round((pro - det) / nums.length * 100)}`; }
        body = `<div class="big">${avg.toLocaleString('de-DE', { maximumFractionDigits: 2 })}</div><div class="mute">Durchschnitt aus ${nums.length}${extra}</div>`; }
      else body = `<ul class="txt">${vals.slice(-8).reverse().map(v => `<li>${esc(v)}</li>`).join('')}</ul>${vals.length > 8 ? `<div class="mute">… und ${vals.length - 8} weitere</div>` : ''}`;
      return `<div class="card"><h3>${i + 1}. ${esc(q.title)}</h3><div class="mute">${vals.length} Antworten</div>${body}</div>`; }).join('')}</div>`;
}
function bindResults() { $('#clear')?.addEventListener('click', async () => { if (await dialog({ title: 'Antworten löschen?', body: '<p>Alle lokal gespeicherten Antworten dieses Formulars werden entfernt. Rückgängig ist möglich.</p>', actions: [{ label: 'Abbrechen', value: false }, { label: 'Löschen', pri: true, value: true }] })) { form.responses = []; api.commit('Antworten löschen'); render(); } }); }
// ---------- Export ----------
function table() {
  const head = ['ID', 'Zeitpunkt', ...(form.anonymous ? [] : ['Name']), ...form.questions.map(q => q.title)];
  const rows = form.responses.map(r => [r.id, new Date(r.t).toLocaleString('de-DE'), ...(form.anonymous ? [] : [r.name]), ...form.questions.map(q => Array.isArray(r.a[q.id]) ? r.a[q.id].join('; ') : r.a[q.id] ?? '')]);
  return [head, ...rows];
}
const csv = rows => '\uFEFF' + rows.map(r => r.map(v => { const s = String(v ?? ''); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(';')).join('\r\n');
function xlsx(rows) {
  const cell = (v, r, c) => { const ref = String.fromCharCode(65 + c % 26) + (c >= 26 ? '' : '') + (r + 1); return typeof v === 'number' ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`; };
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.slice(0, 26).map((v, j) => cell(v, i, j)).join('')}</row>`).join('')}</sheetData></worksheet>`;
  return zip([{ name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Antworten" sheetId="1" r:id="rId1"/></sheets></workbook>' },
    { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
    { name: 'xl/worksheets/sheet1.xml', data: sheet }]);
}
function standaloneHTML() { // eigenständiges Formular; Absenden lädt die Antwort als JSON herunter (zum Re-Import)
  const css = 'body{font:16px/1.5 system-ui;background:#f2f0fb;margin:0;padding:24px}.card{background:#fff;max-width:680px;margin:0 auto 14px;border-radius:10px;padding:22px;border-top:6px solid #6b5ce7}.fq{margin:18px 0}.ql{font-weight:600;display:block;margin-bottom:6px}.inp{width:100%;padding:8px;border:1px solid #ccc;border-radius:6px;font:inherit}.ch{display:block;margin:4px 0}.scale{display:flex;gap:6px;flex-wrap:wrap}.scale span{display:inline-block;padding:6px 10px;border:1px solid #ccc;border-radius:6px}.scale input{display:none}.scale input:checked+span{background:#6b5ce7;color:#fff}.req,.err{color:#c62828}.mute{color:#666;font-size:13px}button{background:#6b5ce7;color:#fff;border:0;padding:10px 18px;border-radius:6px;font:inherit}';
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(form.title)}</title><style>${css}</style></head><body>${fillHTML().replace(' class="card fill"', ' class="card"').replace(/<p class="mute" style="text-align:center">.*?<\/p>/, '')}
<script>const F=${JSON.stringify({ q: form.questions, anon: form.anonymous }).replace(/</g, '\\u003c')};const f=document.getElementById('fill');
function A(){const d=new FormData(f),a={};for(const q of F.q){const v=d.getAll('q_'+q.id).filter(x=>x!=='');a[q.id]=q.type==='multi'?v:(v[0]??'')}return a}
function V(a){const s=new Set();let i=0;while(i<F.q.length){const q=F.q[i];s.add(q.id);const t=['single','dropdown'].includes(q.type)?q.branch?.[a[q.id]]:null;if(t==='end')break;if(t){const j=F.q.findIndex(x=>x.id===t);i=j>i?j:i+1}else i++}return s}
f.oninput=f.onchange=()=>{const v=V(A());document.querySelectorAll('[data-fq]').forEach(d=>d.hidden=!v.has(d.dataset.fq))};f.oninput();
f.onsubmit=e=>{e.preventDefault();const a=A(),v=V(a);let ok=true;for(const q of F.q){const b=document.querySelector('[data-fq="'+q.id+'"] .err');b.textContent='';if(!v.has(q.id)){delete a[q.id];continue}const x=a[q.id];if(q.required&&(x===''||(Array.isArray(x)&&!x.length))){b.textContent='Bitte beantworten.';ok=false}}if(!ok)return;
const r={t:new Date().toISOString(),name:F.anon?'':(new FormData(f).get('__name')||''),a};const u=URL.createObjectURL(new Blob([JSON.stringify({openforms:'antwort',r})],{type:'application/json'}));const l=document.createElement('a');l.href=u;l.download='antwort-'+Date.now()+'.json';l.click();f.innerHTML='<h2>Danke!</h2><p>Die Antwort wurde als Datei gespeichert. Bitte an die Person senden, die das Formular erstellt hat.</p>'};<\/script></body></html>`;
}
const SAMPLE = () => ({ title: 'Feedback zum Sommerfest', desc: 'Drei Minuten, die uns beim nächsten Fest helfen. Danke!', anonymous: false, shuffle: false,
  questions: [{ id: 'q1', type: 'single', title: 'Waren Sie beim Sommerfest?', help: '', required: true, options: ['Ja', 'Nein'], branch: { Nein: 'q5' } },
    { id: 'q2', type: 'rating', title: 'Wie hat Ihnen das Fest gefallen?', help: '1 = gar nicht, 5 = sehr gut', required: true, options: [], branch: {} },
    { id: 'q3', type: 'multi', title: 'Was hat Ihnen besonders gefallen?', help: 'Mehrere Antworten möglich', required: false, options: ['Essen', 'Musik', 'Kinderprogramm', 'Ort'], branch: {} },
    { id: 'q4', type: 'nps', title: 'Würden Sie das Fest Freunden empfehlen?', help: '', required: false, options: [], branch: {} },
    { id: 'q5', type: 'long', title: 'Was sollen wir nächstes Mal anders machen?', help: '', required: false, options: [], branch: {} }],
  responses: [{ id: 1, t: '2026-07-06T10:12:00.000Z', name: 'Aylin', a: { q1: 'Ja', q2: '5', q3: ['Essen', 'Musik'], q4: '9', q5: 'Mehr Sitzplätze im Schatten.' } },
    { id: 2, t: '2026-07-06T11:40:00.000Z', name: '', a: { q1: 'Ja', q2: '4', q3: ['Kinderprogramm'], q4: '8', q5: '' } },
    { id: 3, t: '2026-07-07T08:05:00.000Z', name: 'Jonas', a: { q1: 'Nein', q5: 'Früher ankündigen.' } }] });

createApp({
  id: 'openforms', name: 'OpenForms', icon: '../../shared/icons/OpenForms.svg', accent: '#6b5ce7', sampleName: 'Feedback Sommerfest',
  tagline: 'Formulare und Umfragen bauen, lokal ausfüllen lassen und Antworten auswerten.',
  empty: () => ({ title: 'Unbenanntes Formular', desc: '', anonymous: false, shuffle: false, questions: [newQ('short')], responses: [] }), sample: SAMPLE,
  mount, load(d) { form = d; render(); }, get: () => form,
  imports: [
    { label: 'OpenForms-Datei (.json)', accept: '.json', run: async (f, current) => { const j = JSON.parse(await readText(f)); if (j.openforms === 'antwort' && current) { current.responses.push({ ...j.r, id: current.responses.length + 1 }); return { __merge: true, doc: current }; } if (!Array.isArray(j.questions)) throw new Error('Keine OpenForms-Datei'); return j; } },
    { label: 'Fragen aus Textliste (.txt)', accept: '.txt', run: async f => ({ title: f.name.replace(/\.[^.]+$/, ''), desc: '', anonymous: false, shuffle: false, responses: [], questions: (await readText(f)).split('\n').map(l => l.trim()).filter(Boolean).map(l => ({ ...newQ('short'), title: l })) }) },
  ],
  exports: [
    { label: 'Antworten als CSV (.csv)', ext: 'csv', mime: 'text/csv', run: () => csv(table()) },
    { label: 'Antworten als Excel (.xlsx)', ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', run: () => xlsx(table()) },
    { label: 'Formular als HTML-Seite (.html)', ext: 'html', mime: 'text/html', run: () => standaloneHTML() },
    { label: 'OpenForms-Datei (.json)', ext: 'json', mime: 'application/json', run: d => JSON.stringify(d, null, 1) },
  ],
});
