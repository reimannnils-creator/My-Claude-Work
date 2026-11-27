// Exportiert die festen Inhalte des HTML-Prototyps (data.js) als JSON für die Swift-App.
// Aufruf: node tools/export_content.js /pfad/zu/data.js BetterVok/Resources/Content
const fs = require('fs'), vm = require('vm'), path = require('path');
const [,, src, out] = process.argv;
let code = fs.readFileSync(src, 'utf8');
code += `\n;globalThis.__x = { SUBJECTS, SUBJ_ALL, LEVELS, GOALS, TONES, SAMPLE_COURSES, TIERS, BOT_NAMES, PHOTO_PAIRS, KB: KB.map(k => ({ k: k.k.source, t: k.t, x: k.x, f: k.f })), KB_NAMES, EN_PROMPTS, EN_PRAISE, EN_WORDS, PIKS_TIPS,
  SAY: Object.fromEntries(Object.entries(SAY).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([a, b]) => [a, typeof b === 'function' ? b('{name}') : b]))])) };`;
const ctx = { console, globalThis: null }; ctx.globalThis = ctx; vm.createContext(ctx);
try { vm.runInContext(code, ctx); } catch (e) { console.error('Fehler:', e.message); process.exit(1); }
const x = ctx.__x; fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'sample_courses.json'), JSON.stringify(x.SAMPLE_COURSES));
const rest = { ...x }; delete rest.SAMPLE_COURSES;
fs.writeFileSync(path.join(out, 'content.json'), JSON.stringify(rest, null, 1));
const n = Object.values(x.SAMPLE_COURSES).reduce((a, c) => a + c.units.reduce((b, u) => b + u.cards.length, 0), 0);
console.log('Kurse:', Object.keys(x.SAMPLE_COURSES).join(','), 'Karten:', n);
