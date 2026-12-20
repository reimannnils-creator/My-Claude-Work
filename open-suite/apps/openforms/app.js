// OpenForms · Formulare bauen (Fragetypen, Pflicht, Verzweigung), Vorschau ausfüllen, Antworten lokal sammeln und auswerten; Export CSV/XLSX/HTML/JSON.
import { createApp, B, M, S, NUM, CL, T, $, $$, esc, ic, uid, zip, xml, readText, toast, dialog, clone } from '../../shared/core.js';

const TYPES = { section: '— Neuer Abschnitt —', ranking: 'Rangfolge', likert: 'Likert-Skala', upload: 'Datei-Upload', short: 'Kurzantwort', long: 'Absatz', single: 'Einzelauswahl', multi: 'Mehrfachauswahl', dropdown: 'Dropdown', rating: 'Bewertung (1–5)', nps: 'Weiterempfehlung (0–10)', date: 'Datum', number: 'Zahl', email: 'E-Mail' };
let form, api, view = 'edit', selQ = null;
const hasOpts = t => ['single', 'multi', 'dropdown', 'ranking', 'likert'].includes(t);
const LIKERT = ['Stimme gar nicht zu', 'Stimme nicht zu', 'Neutral', 'Stimme zu', 'Stimme voll zu'];
const quizable = t => ['single', 'multi', 'dropdown', 'short', 'number'].includes(t);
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
  document.documentElement.style.setProperty('--accent', form.accent || DEF_ACCENT); $('#fc').style.background = form.bg || '';
  $('#cnt').textContent = form.responses.length;
  const c = $('#fc'); c.innerHTML = view === 'edit' ? editHTML() : view === 'preview' ? fillHTML() : resultsHTML();
  view === 'edit' ? bindEdit() : view === 'preview' ? bindFill() : bindResults();
}
function editHTML() {
  return `<div class="fwrap"><div class="card head"><input class="ft" id="ftitle" value="${esc(form.title)}" aria-label="Formulartitel"><textarea class="fd" id="fdesc" rows="2" placeholder="Beschreibung">${esc(form.desc)}</textarea>
    <div class="row"><label><input type="checkbox" id="anon" ${form.anonymous ? 'checked' : ''}> Anonym (keine Namen erfassen)</label><label><input type="checkbox" id="shuffle" ${form.shuffle ? 'checked' : ''}> Optionen mischen</label><label><input type="checkbox" id="quiz" ${form.quiz ? 'checked' : ''}> Quiz (Punkte und Feedback)</label></div>
    <details class="settings"><summary>Einstellungen</summary><div class="sg"><label>Beginn<input type="datetime-local" id="sstart" value="${esc(form.start || '')}"></label><label>Ende<input type="datetime-local" id="send" value="${esc(form.end || '')}"></label><label><input type="checkbox" id="once" ${form.once ? 'checked' : ''}> Eine Antwort pro Gerät</label><label><input type="checkbox" id="progress" ${form.progress !== false ? 'checked' : ''}> Fortschrittsbalken</label><label class="wide">Danke-Nachricht<input id="thanks" value="${esc(form.thanks || 'Danke für Ihre Antwort!')}"></label></div></details></div>
    ${form.questions.map((q, i) => q.type === 'section' ? `<div class="card q sec${q.id === selQ ? ' on' : ''}" data-q="${q.id}"><div class="row"><span class="num">§</span><input class="qt" value="${esc(q.title)}" aria-label="Abschnittstitel"><select class="inp qtype" style="width:180px">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}"${k === q.type ? ' selected' : ''}>${v}</option>`).join('')}</select></div><input class="qh" value="${esc(q.help)}" placeholder="Beschreibung des Abschnitts"><div class="row foot"><input type="checkbox" class="req" hidden><span style="flex:1"></span><button class="tb up">↑</button><button class="tb down">↓</button><button class="tb dup">${ic('copy')}</button><button class="tb del">${ic('trash')}</button></div></div>` : `<div class="card q${q.id === selQ ? ' on' : ''}" data-q="${q.id}">
      <div class="row"><span class="num">${i + 1}</span><input class="qt" value="${esc(q.title)}" aria-label="Fragetext"><select class="inp qtype" style="width:180px">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}"${k === q.type ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
      <input class="qh" value="${esc(q.help)}" placeholder="Hinweis (optional)">
      ${hasOpts(q.type) ? `<div class="opts">${q.options.map((o, j) => `<div class="opt"><span class="dot ${q.type}"></span><input value="${esc(o)}" data-o="${j}"><select data-b="${j}" class="inp" style="width:170px" title="Verzweigung"><option value="">→ nächste Frage</option>${form.questions.slice(i + 1).map((t, k) => `<option value="${t.id}"${q.branch?.[o] === t.id ? ' selected' : ''}>→ Frage ${i + k + 2}</option>`).join('')}<option value="end"${q.branch?.[o] === 'end' ? ' selected' : ''}>→ Formular beenden</option></select><button class="tb" data-x="${j}" title="Option entfernen">${ic('x')}</button></div>`).join('')}<button class="tb addopt">${ic('plus')} Option</button></div>` : `<div class="mute" style="margin:6px 0">${{ short: 'Kurzer Text', long: 'Längerer Text', rating: '★★★★★', nps: '0 … 10', date: 'TT.MM.JJJJ', number: 'Zahl', email: 'name@beispiel.de' }[q.type]}</div>`}
      ${form.quiz && quizable(q.type) ? `<div class="quizrow"><label>Punkte <input type="number" class="qp" min="0" value="${q.points ?? 1}"></label><label>Richtige Antwort ${hasOpts(q.type) ? `<select class="qc"${q.type === 'multi' ? ' multiple size="3"' : ''}>${q.options.map(o => `<option${[].concat(q.correct || []).includes(o) ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>` : `<input class="qc" value="${esc(q.correct || '')}">`}</label><label class="wide">Feedback <input class="qf" value="${esc(q.feedback || '')}" placeholder="Erklärung nach dem Absenden"></label></div>` : ''}
      ${q.type === 'likert' ? `<div class="mute" style="margin-left:30px">Skala: ${LIKERT.join(' · ')}. Optionen oben sind die Aussagen.</div>` : ''}
      <div class="row foot"><label><input type="checkbox" class="req" ${q.required ? 'checked' : ''}> Pflichtfeld</label><span style="flex:1"></span><button class="tb up" title="Nach oben">↑</button><button class="tb down" title="Nach unten">↓</button><button class="tb dup" title="Duplizieren">${ic('copy')}</button><button class="tb del" title="Löschen">${ic('trash')}</button></div></div>`).join('')}
    ${form.questions.length ? '' : '<p class="mute" style="text-align:center">Noch keine Fragen. Typ oben wählen und „Frage“ drücken.</p>'}</div>`;
}
function bindEdit() {
  $('#ftitle').oninput = e => { form.title = e.target.value; api.typing(); }; $('#fdesc').oninput = e => { form.desc = e.target.value; api.typing(); };
  $('#anon').onchange = e => { form.anonymous = e.target.checked; api.commit('Einstellung'); };
  $('#quiz').onchange = e => { form.quiz = e.target.checked; api.commit('Quiz'); render(); };
  [['#sstart', 'start'], ['#send', 'end'], ['#thanks', 'thanks']].forEach(([id, k]) => $(id).onchange = e => { form[k] = e.target.value; api.commit('Einstellung'); });
  [['#once', 'once'], ['#progress', 'progress']].forEach(([id, k]) => $(id).onchange = e => { form[k] = e.target.checked; api.commit('Einstellung'); }); $('#shuffle').onchange = e => { form.shuffle = e.target.checked; api.commit('Einstellung'); };
  $$('.card.q').forEach(card => {
    const q = form.questions.find(x => x.id === card.dataset.q); const i = form.questions.indexOf(q);
    card.onfocusin = () => { if (selQ !== q.id) { selQ = q.id; $$('.card.q').forEach(c => c.classList.toggle('on', c === card)); } };
    $('.qt', card).oninput = e => { q.title = e.target.value; api.typing(); }; $('.qh', card).oninput = e => { q.help = e.target.value; api.typing(); };
    $('.qtype', card).onchange = e => { q.type = e.target.value; if (hasOpts(q.type) && !q.options.length) q.options = ['Option 1', 'Option 2']; api.commit('Typ'); render(); };
    $('.req', card).onchange = e => { q.required = e.target.checked; api.commit('Pflicht'); };
    $('.qp', card)?.addEventListener('change', e => { q.points = +e.target.value; api.commit('Punkte'); });
    $('.qc', card)?.addEventListener('change', e => { q.correct = e.target.multiple ? [...e.target.selectedOptions].map(o => o.value) : e.target.value; api.commit('Lösung'); });
    $('.qf', card)?.addEventListener('change', e => { q.feedback = e.target.value; api.commit('Feedback'); });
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
    case 'ranking': return `<ol class="rank" data-rank="${n}">${q.options.map(o => `<li data-v="${esc(o)}"><span>${esc(o)}</span><button type="button" class="tb" data-mv="-1" aria-label="hoch">↑</button><button type="button" class="tb" data-mv="1" aria-label="runter">↓</button></li>`).join('')}</ol><input type="hidden" name="${n}" value="${esc(q.options.join('|'))}">`;
    case 'likert': return `<div class="lik"><table><tr><th></th>${LIKERT.map(l => `<th>${esc(l)}</th>`).join('')}</tr>${q.options.map((o, j) => `<tr><td>${esc(o)}</td>${LIKERT.map((_, k) => `<td><input type="radio" name="${n}__${j}" value="${k + 1}" aria-label="${esc(o)}: ${LIKERT[k]}"></td>`).join('')}</tr>`).join('')}</table></div>`;
    case 'upload': return `<input type="file" name="${n}" class="inp" style="height:auto;padding:6px"><div class="mute">Bis 1 MB, wird lokal mit der Antwort gespeichert.</div>`;
    case 'nps': return `<div class="scale nps">${Array.from({ length: 11 }, (_, v) => `<label><input type="radio" name="${n}" value="${v}"><span>${v}</span></label>`).join('')}</div><div class="mute" style="display:flex;justify-content:space-between"><span>unwahrscheinlich</span><span>sehr wahrscheinlich</span></div>`;
  }
}
function fillHTML() {
  return `<div class="fwrap"><form class="card fill" id="fill" novalidate><h1>${esc(form.title)}</h1><p class="mute">${esc(form.desc)}</p>
    ${form.anonymous ? '' : '<div class="fq"><label class="ql">Ihr Name <span class="mute">(optional)</span></label><input class="inp" name="__name"></div>'}
    ${form.progress !== false && pages().length > 1 ? '<div class="prog"><i id="pbar"></i></div>' : ''}
    ${(() => { let k = 0, pg = 0; return form.questions.map(q => q.type === 'section' ? `<div class="fsec" data-page="${++pg}"><h2>${esc(q.title)}</h2><p class="mute">${esc(q.help || '')}</p></div>` : `<div class="fq" data-fq="${q.id}" data-page="${pg}"><label class="ql">${++k}. ${esc(q.title)}${q.required ? ' <span class="req">*</span>' : ''}${form.quiz && quizable(q.type) ? ` <span class="pill">${q.points ?? 1} P.</span>` : ''}</label>${q.help ? `<div class="mute">${esc(q.help)}</div>` : ''}${fieldHTML(q)}<div class="err"></div><div class="fb"></div></div>`).join(''); })()}
    <div class="row pager"><button class="os-btn" type="button" id="prev">Zurück</button><span style="flex:1"></span><button class="os-btn" type="button" id="next">Weiter</button><button class="os-btn pri" type="submit" id="submit">Absenden</button></div></form><p class="mute" style="text-align:center">Antworten werden nur lokal in diesem Dokument gespeichert.</p></div>`;
}
const pages = () => { const P = [[]]; form.questions.forEach(q => q.type === 'section' ? P.push([]) : P.at(-1).push(q)); return P.filter((p, i) => p.length || i === 0); };
function answers(f) { const fd = new FormData(f); const a = {}; for (const q of form.questions) { if (q.type === 'section') continue; if (q.type === 'likert') { a[q.id] = Object.fromEntries(q.options.map((o, j) => [o, fd.get(`q_${q.id}__${j}`) || ''])); continue; } if (q.type === 'upload') { const file = fd.get(`q_${q.id}`); a[q.id] = file && file.name ? (uploads[q.id] || { name: file.name, size: file.size }) : ''; continue; } const v = fd.getAll(`q_${q.id}`).filter(x => x !== ''); a[q.id] = q.type === 'multi' ? v : q.type === 'ranking' ? String(v[0] || '').split('|') : v[0] ?? ''; } return { a, name: fd.get('__name') || '' }; }
const uploads = {};
function score(a) { let got = 0, max = 0; const res = {}; for (const q of form.questions) { if (!quizable(q.type) || q.correct == null || q.correct === '') continue; const p = q.points ?? 1; max += p; const v = a[q.id]; const ok = Array.isArray(q.correct) ? JSON.stringify([...(v || [])].sort()) === JSON.stringify([...q.correct].sort()) : String(v ?? '').trim().toLowerCase() === String(q.correct).trim().toLowerCase(); if (ok) got += p; res[q.id] = ok; } return { got, max, res }; }
function visible(a) { const vis = new Set(); let i = 0; while (i < form.questions.length) { const q = form.questions[i]; vis.add(q.id); const t = hasOpts(q.type) && q.type !== 'multi' ? q.branch?.[a[q.id]] : null; if (t === 'end') break; if (t) { const j = form.questions.findIndex(x => x.id === t); i = j > i ? j : i + 1; } else i++; } return vis; }
function bindFill() {
  const f = $('#fill'); let page = 0; const nP = Math.max(1, ...$$('[data-page]', f).map(x => +x.dataset.page + 1));
  const now = new Date(); if ((form.start && now < new Date(form.start)) || (form.end && now > new Date(form.end))) { f.innerHTML = `<h1>${esc(form.title)}</h1><p>Dieses Formular nimmt ${form.start && now < new Date(form.start) ? 'ab ' + new Date(form.start).toLocaleString('de-DE') : 'seit ' + new Date(form.end).toLocaleString('de-DE') + ' keine'} Antworten ${form.start && now < new Date(form.start) ? 'entgegen' : 'mehr an'}.</p>`; return; }
  if (form.once && localStorage.getItem('openforms:sent:' + form.title)) { f.innerHTML = `<h1>${esc(form.title)}</h1><p>Von diesem Gerät wurde bereits eine Antwort gesendet.</p><button class="os-btn" type="button" id="again">Trotzdem erneut (Test)</button>`; $('#again').onclick = () => { localStorage.removeItem('openforms:sent:' + form.title); render(); }; return; }
  const upd = () => { const { a } = answers(f); const vis = visible(a); $$('[data-fq]', f).forEach(d => d.hidden = !vis.has(d.dataset.fq) || +d.dataset.page !== page); $$('.fsec', f).forEach(d => d.hidden = +d.dataset.page !== page); $('#prev').hidden = page === 0; $('#next').hidden = page >= nP - 1; $('#submit').hidden = page < nP - 1; const bar = $('#pbar'); if (bar) bar.style.width = ((page + 1) / nP * 100) + '%'; };
  f.oninput = upd; f.onchange = e => { if (e.target.type === 'file' && e.target.files[0]) { const file = e.target.files[0]; const qid = e.target.name.slice(2); if (file.size > 1048576) { toast('Datei ist größer als 1 MB'); e.target.value = ''; } else { const rd = new FileReader(); rd.onload = () => uploads[qid] = { name: file.name, size: file.size, type: file.type, data: rd.result }; rd.readAsDataURL(file); } } upd(); };
  $$('.rank', f).forEach(ol => ol.onclick = e => { const b = e.target.closest('[data-mv]'); if (!b) return; const li = b.closest('li'); const d = +b.dataset.mv; if (d < 0 && li.previousElementSibling) ol.insertBefore(li, li.previousElementSibling); if (d > 0 && li.nextElementSibling) ol.insertBefore(li.nextElementSibling, li); f.querySelector(`input[name="${ol.dataset.rank}"]`).value = $$('li', ol).map(x => x.dataset.v).join('|'); });
  const pageOk = () => { let ok = true; const { a } = answers(f); const vis = visible(a); for (const q of form.questions.filter(q => q.type !== 'section')) { const d = $(`[data-fq="${q.id}"]`, f); if (+d.dataset.page !== page || !vis.has(q.id)) continue; const box = $('.err', d); box.textContent = ''; const v = a[q.id]; if (q.required && (v === '' || (Array.isArray(v) && !v.length) || (q.type === 'likert' && Object.values(v).some(x => !x)))) { box.textContent = 'Bitte beantworten.'; ok = false; } } return ok; };
  $('#next').onclick = () => { if (pageOk()) { page++; upd(); f.scrollIntoView(); } }; $('#prev').onclick = () => { page--; upd(); };
  upd();
  f.onsubmit = e => {
    e.preventDefault(); const { a, name } = answers(f); const vis = visible(a); let ok = true;
    for (const q of form.questions) { if (q.type === 'section') continue; const box = $(`[data-fq="${q.id}"] .err`, f); box.textContent = ''; if (!vis.has(q.id)) { delete a[q.id]; continue; } const v = a[q.id];
      if (q.type === 'section') continue; if (q.required && (v === '' || (Array.isArray(v) && !v.length) || (q.type === 'likert' && Object.values(v || {}).some(x => !x)))) { box.textContent = 'Bitte beantworten.'; ok = false; }
      else if (q.type === 'email' && v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { box.textContent = 'Keine gültige E-Mail-Adresse.'; ok = false; } }
    if (!ok) { $('.err:not(:empty)', f)?.closest('.fq').scrollIntoView({ block: 'center' }); return; }
    const sc = form.quiz ? score(a) : null; form.responses.push({ id: form.responses.length + 1, t: new Date().toISOString(), name: form.anonymous ? '' : name, a, ...(sc ? { score: sc.got, max: sc.max } : {}) }); api.commit('Antwort'); if (form.once) localStorage.setItem('openforms:sent:' + form.title, '1');
    f.innerHTML = `<h1>${esc(form.thanks || 'Danke für Ihre Antwort!')}</h1>${sc ? `<p class="big">${sc.got} von ${sc.max} Punkten</p>${form.questions.filter(q => q.id in sc.res).map(q => `<div class="fbk ${sc.res[q.id] ? 'ok' : 'no'}"><b>${sc.res[q.id] ? '✓' : '✗'} ${esc(q.title)}</b>${sc.res[q.id] ? '' : `<div>Richtig: ${esc([].concat(q.correct).join(', '))}</div>`}${q.feedback ? `<div class="mute">${esc(q.feedback)}</div>` : ''}</div>`).join('')}` : ''}<button class="os-btn" type="button" id="again">Weitere Antwort</button>`; $('#again').onclick = render; $('#cnt').textContent = form.responses.length;
  };
}
function resultsHTML() {
  const R = form.responses; if (!R.length) return `<div class="fwrap"><div class="card"><h2>Noch keine Antworten</h2><p class="mute">In „Vorschau ausfüllen“ testen oder das Formular als HTML exportieren und Antworten als JSON zurück importieren.</p></div></div>`;
  return `<div class="fwrap"><div class="card"><h2>${R.length} Antwort${R.length === 1 ? '' : 'en'}</h2><p class="mute">Zuletzt: ${new Date(R.at(-1).t).toLocaleString('de-DE')}</p>${R.some(r => r.max) ? `<p>Durchschnittliche Punktzahl: <b>${(R.filter(r => r.max).reduce((s, r) => s + r.score / r.max, 0) / R.filter(r => r.max).length * 100).toFixed(0)} %</b></p>` : ''}<button class="os-btn" id="clear">${ic('trash')} Alle Antworten löschen</button></div>
    ${form.questions.map((q, i) => { const vals = R.map(r => r.a[q.id]).filter(v => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length));
      let body;
      if (q.type === 'section') return '';
      if (q.type === 'ranking') { const avg = q.options.map(o => [o, vals.map(v => v.indexOf(o) + 1).filter(x => x > 0)]).map(([o, r]) => [o, r.length ? r.reduce((s, x) => s + x, 0) / r.length : 0]).sort((a, b) => a[1] - b[1]); body = `<ol>${avg.map(([o, r]) => `<li>${esc(o)} <span class="mute">Ø Rang ${r.toLocaleString('de-DE', { maximumFractionDigits: 1 })}</span></li>`).join('')}</ol>`; }
      else if (q.type === 'likert') { body = q.options.map(o => { const n = vals.map(v => +v[o]).filter(Boolean); const av = n.length ? n.reduce((s, x) => s + x, 0) / n.length : 0; return `<div class="bar"><span>${esc(o)}</span><div><i style="width:${av / 5 * 100}%"></i></div><b>${av.toLocaleString('de-DE', { maximumFractionDigits: 1 })}</b></div>`; }).join(''); }
      else if (q.type === 'upload') body = `<ul class="txt">${vals.map(v => `<li>${esc(v.name)} <span class="mute">${Math.round((v.size || 0) / 1024)} KB</span></li>`).join('')}</ul>`;
      else if (hasOpts(q.type)) { const cnt = Object.fromEntries(q.options.map(o => [o, 0])); vals.flat().forEach(v => cnt[v] = (cnt[v] || 0) + 1); const max = Math.max(1, ...Object.values(cnt));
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
  const head = ['ID', 'Zeitpunkt', ...(form.anonymous ? [] : ['Name']), ...form.questions.filter(q => q.type !== 'section').map(q => q.title), ...(form.quiz ? ['Punkte', 'Maximal'] : [])];
  const rows = form.responses.map(r => [r.id, new Date(r.t).toLocaleString('de-DE'), ...(form.anonymous ? [] : [r.name]), ...form.questions.filter(q => q.type !== 'section').map(q => { const v = r.a[q.id]; return Array.isArray(v) ? v.join('; ') : v && typeof v === 'object' ? (v.name || Object.entries(v).map(([k, x]) => `${k}: ${x}`).join('; ')) : v ?? ''; }), ...(form.quiz ? [r.score ?? '', r.max ?? ''] : [])]);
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
  const css = '#prev,#next,.prog{display:none}.rank li{display:flex;gap:6px;align-items:center;padding:6px;background:#f1f0fb;border-radius:8px;margin:4px 0}.rank li span{flex:1}.lik table{width:100%;border-collapse:collapse}.lik td{text-align:center;border-top:1px solid #ddd;padding:6px}.lik td:first-child{text-align:left}.tb{border:0;background:#e5e3f7;border-radius:6px}body{font:16px/1.5 system-ui;background:#f2f0fb;margin:0;padding:24px}.card{background:#fff;max-width:680px;margin:0 auto 14px;border-radius:10px;padding:22px;border-top:6px solid #6b5ce7}.fq{margin:18px 0}.ql{font-weight:600;display:block;margin-bottom:6px}.inp{width:100%;padding:8px;border:1px solid #ccc;border-radius:6px;font:inherit}.ch{display:block;margin:4px 0}.scale{display:flex;gap:6px;flex-wrap:wrap}.scale span{display:inline-block;padding:6px 10px;border:1px solid #ccc;border-radius:6px}.scale input{display:none}.scale input:checked+span{background:#6b5ce7;color:#fff}.req,.err{color:#c62828}.mute{color:#666;font-size:13px}button{background:#6b5ce7;color:#fff;border:0;padding:10px 18px;border-radius:6px;font:inherit}';
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(form.title)}</title><style>${css.replace(/#6b5ce7/g, form.accent || '#6b5ce7').replace('#f2f0fb', form.bg || '#f2f0fb')}</style></head><body>${fillHTML().replace(' class="card fill"', ' class="card"').replace(/<p class="mute" style="text-align:center">.*?<\/p>/, '')}
<script>const F=${JSON.stringify({ q: form.questions, anon: form.anonymous }).replace(/</g, '\\u003c')};const f=document.getElementById('fill');
function A(){const d=new FormData(f),a={};for(const q of F.q){const v=d.getAll('q_'+q.id).filter(x=>x!=='');a[q.id]=q.type==='multi'?v:(v[0]??'')}return a}
function V(a){const s=new Set();let i=0;while(i<F.q.length){const q=F.q[i];s.add(q.id);const t=['single','dropdown'].includes(q.type)?q.branch?.[a[q.id]]:null;if(t==='end')break;if(t){const j=F.q.findIndex(x=>x.id===t);i=j>i?j:i+1}else i++}return s}
f.oninput=f.onchange=()=>{const v=V(A());document.querySelectorAll('[data-fq]').forEach(d=>d.hidden=!v.has(d.dataset.fq))};f.oninput();document.querySelectorAll('.rank').forEach(ol=>ol.onclick=e=>{const b=e.target.closest('[data-mv]');if(!b)return;const li=b.closest('li');if(+b.dataset.mv<0&&li.previousElementSibling)ol.insertBefore(li,li.previousElementSibling);if(+b.dataset.mv>0&&li.nextElementSibling)ol.insertBefore(li.nextElementSibling,li);f.querySelector('input[name="'+ol.dataset.rank+'"]').value=[...ol.children].map(x=>x.dataset.v).join('|')});
f.onsubmit=e=>{e.preventDefault();const a=A(),v=V(a);let ok=true;for(const q of F.q){const b=document.querySelector('[data-fq="'+q.id+'"] .err');b.textContent='';if(!v.has(q.id)){delete a[q.id];continue}const x=a[q.id];if(q.required&&(x===''||(Array.isArray(x)&&!x.length))){b.textContent='Bitte beantworten.';ok=false}}if(!ok)return;
const r={t:new Date().toISOString(),name:F.anon?'':(new FormData(f).get('__name')||''),a};const u=URL.createObjectURL(new Blob([JSON.stringify({openforms:'antwort',r})],{type:'application/json'}));const l=document.createElement('a');l.href=u;l.download='antwort-'+Date.now()+'.json';l.click();f.innerHTML='<h2>Danke!</h2><p>Die Antwort wurde als Datei gespeichert. Bitte an die Person senden, die das Formular erstellt hat.</p>'};<\/script></body></html>`;
}
const SAMPLE = () => ({ title: 'Feedback zum Sommerfest', desc: 'Drei Minuten, die uns beim nächsten Fest helfen. Danke!', anonymous: false, shuffle: false,
  questions: [{ id: 'q1', type: 'single', title: 'Waren Sie beim Sommerfest?', help: '', required: true, options: ['Ja', 'Nein'], branch: { Nein: 'q5' } },
    { id: 'q2', type: 'rating', title: 'Wie hat Ihnen das Fest gefallen?', help: '1 = gar nicht, 5 = sehr gut', required: true, options: [], branch: {} },
    { id: 'q3', type: 'multi', title: 'Was hat Ihnen besonders gefallen?', help: 'Mehrere Antworten möglich', required: false, options: ['Essen', 'Musik', 'Kinderprogramm', 'Ort'], branch: {} },
    { id: 'q4', type: 'nps', title: 'Würden Sie das Fest Freunden empfehlen?', help: '', required: false, options: [], branch: {} },
    { id: 's2', type: 'section', title: 'Ausblick', help: 'Zwei Fragen zum nächsten Fest', required: false, options: [], branch: {} },
    { id: 'q6', type: 'ranking', title: 'Was ist Ihnen am wichtigsten?', help: 'Wichtigstes nach oben', required: false, options: ['Essen', 'Musik', 'Preis', 'Schatten'], branch: {} },
    { id: 'q7', type: 'likert', title: 'Wie sehr stimmen Sie zu?', help: '', required: false, options: ['Der Termin passt', 'Die Lautstärke war angenehm'], branch: {} },
    { id: 'q5', type: 'long', title: 'Was sollen wir nächstes Mal anders machen?', help: '', required: false, options: [], branch: {} }],
  responses: [{ id: 1, t: '2026-07-06T10:12:00.000Z', name: 'Aylin', a: { q1: 'Ja', q2: '5', q3: ['Essen', 'Musik'], q4: '9', q5: 'Mehr Sitzplätze im Schatten.' } },
    { id: 2, t: '2026-07-06T11:40:00.000Z', name: '', a: { q1: 'Ja', q2: '4', q3: ['Kinderprogramm'], q4: '8', q5: '' } },
    { id: 3, t: '2026-07-07T08:05:00.000Z', name: 'Jonas', a: { q1: 'Nein', q5: 'Früher ankündigen.' } }] });

// ---------- Menüband ----------
const DEF_ACCENT = '#6b5ce7';
function addQType(type) { const q = newQ(type); const i = form.questions.findIndex(x => x.id === selQ); form.questions.splice(i < 0 ? form.questions.length : i + 1, 0, q); selQ = q.id; api.commit('Frage'); if (view !== 'edit') { view = 'edit'; $$('[data-v]').forEach(x => x.classList.toggle('on', x.dataset.v === 'edit')); } render(); setTimeout(() => $(`[data-q="${q.id}"] .qt`)?.select(), 30); }
const curQ = () => form.questions.find(x => x.id === selQ);
function qOp(op) { const q = curQ(); if (!q) return toast('Zuerst eine Frage anklicken'); const i = form.questions.indexOf(q); if (op === 'up' && i > 0) form.questions.splice(i - 1, 0, form.questions.splice(i, 1)[0]); else if (op === 'down' && i < form.questions.length - 1) form.questions.splice(i + 1, 0, form.questions.splice(i, 1)[0]); else if (op === 'dup') { const c = { ...clone(q), id: uid() }; form.questions.splice(i + 1, 0, c); selQ = c.id; } else if (op === 'del') { form.questions.splice(i, 1); selQ = null; } else if (op === 'req') q.required = !q.required; else if (op === 'opt') { if (!hasOpts(q.type)) return toast('Diese Frage hat keine Optionen'); q.options.push(`Option ${q.options.length + 1}`); } else return; api.commit('Frage'); render(); }
function allReq(v) { form.questions.forEach(q => { if (q.type !== 'section') q.required = v; }); api.commit(v ? 'Alles Pflicht' : 'Pflicht aufgehoben'); render(); }
function clearBranch() { form.questions.forEach(q => { q.branch = {}; }); api.commit('Verzweigungen gelöscht'); render(); }
function setForm(k, v, l = 'Einstellung') { form[k] = v; api.commit(l); render(); }
async function askForm(k, title, label) { const v = await (await import('../../shared/core.js')).ask(title, label, form[k] || ''); if (v != null) setForm(k, v, title); }
function fakeResponses(n = 5) { const rnd = a => a[Math.floor(Math.random() * a.length)]; for (let i = 0; i < n; i++) { const a = {}; form.questions.forEach(q => { if (q.type === 'section') return; a[q.id] = hasOpts(q.type) && q.type !== 'likert' && q.options.length ? (q.type === 'multi' ? [rnd(q.options)] : rnd(q.options)) : q.type === 'rating' ? String(1 + Math.floor(Math.random() * 5)) : q.type === 'nps' ? String(Math.floor(Math.random() * 11)) : q.type === 'number' ? String(Math.floor(Math.random() * 100)) : q.type === 'date' ? '2026-12-' + String(10 + i).padStart(2, '0') : q.type === 'email' ? `test${i}@example.org` : 'Beispielantwort ' + (i + 1); }); form.responses.push({ at: Date.now() - i * 3600000, a }); } api.commit('Testantworten'); render(); toast(`${n} Testantworten erzeugt`); }
async function qrDlg() { const u = await (await import('../../shared/core.js')).ask('QR-Code', 'Adresse oder Text für den QR-Code', 'https://'); if (!u) return; const { qrSvg } = await import('./qr.js'); dialog({ title: 'QR-Code', body: `<div style="background:#fff;padding:14px;border-radius:8px;text-align:center">${qrSvg(u, 6)}</div><p class="mute" style="text-align:center">${esc(u)}</p>` }); }
async function qrDownload() { const u = await (await import('../../shared/core.js')).ask('QR-Code speichern', 'Adresse oder Text', 'https://'); if (!u) return; const { qrSvg } = await import('./qr.js'); (await import('../../shared/core.js')).download('qr-code.svg', qrSvg(u, 8), 'image/svg+xml'); }
function previewWidth(w) { const f = $('#fc'); f.dataset.w = w; f.style.setProperty('--pw', w ? w + 'px' : ''); f.classList.toggle('narrow', !!w); }
const QGROUPS = { 'Auswahl': ['single', 'multi', 'dropdown', 'ranking', 'likert'], 'Text': ['short', 'long', 'email'], 'Bewertung': ['rating', 'nps'], 'Weitere': ['number', 'date', 'upload'], 'Struktur': ['section'] };
const formsRibbon = (api2, G, pick) => [
  { id: 'Start', groups: [
    { label: 'Ansicht', items: [['edit', 'Fragen', 'list'], ['preview', 'Vorschau', 'eye'], ['results', 'Antworten', 'chart']].map(([v, l, i]) => B(i, l, () => { view = v; $$('[data-v]').forEach(x => x.classList.toggle('on', x.dataset.v === v)); render(); }, { on: () => view === v })) },
    { label: 'Frage hinzufügen', items: [B('plus', 'Frage', () => addQType('single')), ...Object.entries(QGROUPS).map(([g, ts]) => M('plus', g, ts.map(t => ({ label: TYPES[t], run: () => addQType(t) }))))] },
    { label: 'Ausgewählte Frage', rows: 3, items: [B('up', 'Nach oben', () => qOp('up'), { s: 1 }), B('down', 'Nach unten', () => qOp('down'), { s: 1 }), B('copy', 'Duplizieren', () => qOp('dup'), { s: 1 }), B('trash', 'Löschen', () => qOp('del'), { s: 1 }), B('check', 'Pflichtfeld', () => qOp('req'), { s: 1, on: () => !!curQ()?.required }), B('plus', 'Option hinzufügen', () => qOp('opt'), { s: 1 })] },
  ] },
  { id: 'Einfügen', groups: Object.entries(QGROUPS).map(([g, ts]) => ({ label: g, items: ts.map(t => B({ single: 'ellipse', multi: 'check', dropdown: 'down', ranking: 'list', likert: 'grid', short: 'text', long: 'align', email: 'link', rating: 'star', nps: 'chart', number: 'plus', date: 'clock', upload: 'up', section: 'hr' }[t], TYPES[t].replace('— Neuer Abschnitt —', 'Abschnitt'), () => addQType(t))) })) },
  { id: 'Design', groups: [
    { label: 'Farben', items: [CL('Akzentfarbe', () => form.accent || DEF_ACCENT, v => setForm('accent', v, 'Akzentfarbe')), CL('Hintergrund', () => form.bg || '#f2f0fb', v => setForm('bg', v, 'Hintergrund')), B('eraser', 'Zurücksetzen', () => { delete form.accent; delete form.bg; api.commit('Design zurücksetzen'); render(); })] },
    { label: 'Designs', items: [M('fill', 'Vorgaben', [['Violett', '#6b5ce7', '#f2f0fb'], ['Blau', '#2f6fec', '#eef3fd'], ['Grün', '#0f9d58', '#eef8f1'], ['Orange', '#ea6a1c', '#fdf3ec'], ['Rot', '#d33f49', '#fdeeee'], ['Graphit', '#444b57', '#eceef1']].map(([n, a, b]) => ({ label: n, run: () => { form.accent = a; form.bg = b; api.commit('Design'); render(); } })))] },
  ] },
  { id: 'Logik', groups: [
    { label: 'Fragen', rows: 3, items: [B('check', 'Alle Pflicht', () => allReq(true), { s: 1 }), B('x', 'Pflicht aufheben', () => allReq(false), { s: 1 }), B('x', 'Verzweigungen löschen', clearBranch, { s: 1 })] },
    { label: 'Optionen', items: [B('list', 'Optionen mischen', () => setForm('shuffle', !form.shuffle, 'Mischen'), { on: () => !!form.shuffle }), B('star', 'Quiz-Modus', () => setForm('quiz', !form.quiz, 'Quiz'), { on: () => !!form.quiz })] },
    { label: 'Hinweis', items: [T('Verzweigungen setzt du bei der Frage: je Option „→ springe zu …“.')] },
  ] },
  { id: 'Einstellungen', groups: [
    { label: 'Antworten', items: [B('lock', 'Anonym', () => setForm('anonymous', !form.anonymous, 'Anonym'), { on: () => !!form.anonymous }), B('check', 'Eine Antwort je Person', () => setForm('once', !form.once, 'Einmal'), { on: () => !!form.once }), B('chart', 'Fortschrittsbalken', () => setForm('progress', !form.progress, 'Fortschritt'), { on: () => !!form.progress })] },
    { label: 'Zeitraum', items: [B('clock', 'Beginn', () => askForm('start', 'Beginn', 'Datum/Zeit, z. B. 2026-12-24T08:00')), B('clock', 'Ende', () => askForm('end', 'Ende', 'Datum/Zeit, z. B. 2026-12-31T18:00')), B('x', 'Zeitraum aufheben', () => { delete form.start; delete form.end; api.commit('Zeitraum'); render(); })] },
    { label: 'Texte', items: [B('text', 'Titel', () => askForm('title', 'Titel', 'Formulartitel')), B('text', 'Beschreibung', () => askForm('desc', 'Beschreibung', 'Beschreibung')), B('text', 'Dankestext', () => askForm('thanks', 'Dankestext', 'Text nach dem Absenden'))] },
  ] },
  { id: 'Antworten', groups: [
    { label: 'Ansicht', items: [B('chart', 'Übersicht', () => { view = 'results'; $$('[data-v]').forEach(x => x.classList.toggle('on', x.dataset.v === 'results')); render(); })] },
    { label: 'Exportieren', items: [B('table', 'CSV', () => window.__openApp.exportAs('csv')), B('table', 'Excel', () => window.__openApp.exportAs('xlsx')), B('code', 'JSON', () => window.__openApp.exportAs('json'))] },
    { label: 'Testen', items: [B('plus', '5 Testantworten', () => fakeResponses(5)), B('trash', 'Alle löschen', async () => { if (!form.responses.length) return toast('Keine Antworten'); if (await dialog({ title: 'Alle Antworten löschen?', body: `<p>${form.responses.length} Antwort(en) werden gelöscht.</p>`, actions: [{ label: 'Abbrechen', value: false }, { label: 'Löschen', pri: true, value: true }] })) { form.responses = []; api.commit('Antworten gelöscht'); render(); } })] },
  ] },
  { id: 'Freigeben', groups: [
    { label: 'Verteilen', items: [B('code', 'HTML-Seite', () => window.__openApp.exportAs('html')), B('copy', 'HTML kopieren', async () => { try { await navigator.clipboard.writeText(standaloneHTML()); toast('HTML in der Zwischenablage'); } catch { toast('Zwischenablage nicht erlaubt'); } })] },
    { label: 'QR-Code', items: [B('grid', 'QR-Code', qrDlg), B('down', 'QR speichern', qrDownload)] },
    { label: 'Vorschau auf', items: [B('page', 'Handy', () => previewWidth(390)), B('page', 'Tablet', () => previewWidth(768)), B('page', 'Desktop', () => previewWidth(0))] },
  ] },
];

createApp({
  id: 'openforms', ribbon: formsRibbon, name: 'OpenForms', icon: '../../shared/icons/OpenForms.svg', accent: '#6b5ce7', sampleName: 'Feedback Sommerfest',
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
