// Mojang's font sheets and the built-in replacement must give every text the same width
import { Font } from '../engine/uifont.js';
const own = new Font(), real = new Font(), P = JSON.parse(await new Promise(r => { let t = ''; process.stdin.on('data', c => t += c).on('end', () => r(t)); })), wrong = [];
for (const p of P) { const b = Buffer.from(p.raw, 'base64'); real.sheet({ w: b.readUInt32LE(0), h: b.readUInt32LE(4), data: new Uint8Array(b.buffer, b.byteOffset + 8, b.length - 8) }, p.chars, p.height, p.ascent); }
for (const c of Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).join('') + 'ÄÖÜäöüßéèáàñçÇ§€…„“”’–—©®™·°') { const a = real.glyph(c).adv, b = own.glyph(c).adv; if (a !== b) wrong.push(`${c} ${a}/${b}`); }
const lost = [...own.unknown, ...real.unknown].join(''); if (wrong.length || lost) console.log(`Breite Mojang/Ersatz: ${wrong.join(', ')}; unbekannt: ${lost}`);
