// Markdown ⇄ HTML und HTML-Bereinigung (Allowlist). Ohne Abhängigkeiten; genutzt von Suite und OpenHarness.
const E = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => /^(https?:|mailto:|#|\/|\.\/|data:image\/(png|jpe?g|gif|webp);)/i.test(u.trim()) ? u.trim() : '#';

export function inline(s) {
  const codes = [];
  s = s.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, b, c) => { codes.push(`<code>${E(c.trim() === '' ? c : c.replace(/^ (.*) $/, '$1'))}</code>`); return `\u0000${codes.length - 1}\u0000`; });
  s = E(s);
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (_, a, u) => `<img alt="${a}" src="${E(safeUrl(u.replace(/&amp;/g, '&')))}">`);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (_, t, u) => `<a href="${E(safeUrl(u.replace(/&amp;/g, '&')))}" target="_blank" rel="noopener noreferrer">${t}</a>`);
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;:!?])/g, (_, p, u) => `${p}<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
  s = s.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>').replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>').replace(/__([^_\n]+?)__/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*\w])\*([^*\n]+?)\*(?!\w)/g, '$1<em>$2</em>').replace(/(^|[^_\w])_([^_\n]+?)_(?!\w)/g, '$1<em>$2</em>');
  s = s.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => codes[+i]);
}
// Liefert HTML; Codeblöcke als <pre data-lang="x"><code class="language-x">…</code></pre>
export function mdToHtml(md, { codeBlock } = {}) {
  const L = String(md ?? '').replace(/\r\n?/g, '\n').split('\n'); let i = 0, out = '';
  const isTableSep = l => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
  const cells = l => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
  while (i < L.length) {
    const l = L[i];
    if (/^\s*$/.test(l)) { i++; continue; }
    let m;
    if ((m = /^(\s*)(`{3,}|~{3,})\s*([\w+#.-]*)[^\n]*$/.exec(l))) { // Code-Fence
      const fence = m[2], lang = m[3]; const buf = []; i++;
      while (i < L.length && !L[i].trimStart().startsWith(fence)) buf.push(L[i++]);
      const closed = i < L.length; i++;
      const code = buf.join('\n');
      out += codeBlock ? codeBlock(code, lang, closed) : `<pre data-lang="${E(lang)}"><code class="language-${E(lang || 'text')}">${E(code)}</code></pre>`;
      continue;
    }
    if ((m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(l))) { out += `<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`; i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { out += '<hr>'; i++; continue; }
    if (/^\s*>/.test(l)) { const b = []; while (i < L.length && /^\s*>/.test(L[i])) b.push(L[i++].replace(/^\s*> ?/, '')); out += `<blockquote>${mdToHtml(b.join('\n'), { codeBlock })}</blockquote>`; continue; }
    if (l.includes('|') && i + 1 < L.length && isTableSep(L[i + 1])) {
      const head = cells(l), al = cells(L[i + 1]).map(c => c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : ''); i += 2; const rows = [];
      while (i < L.length && L[i].includes('|') && L[i].trim()) rows.push(cells(L[i++]));
      const st = j => al[j] ? ` style="text-align:${al[j]}"` : '';
      out += `<div class="tbl"><table><thead><tr>${head.map((h, j) => `<th${st(j)}>${inline(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${head.map((_, j) => `<td${st(j)}>${inline(r[j] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      continue;
    }
    if ((m = /^(\s*)([-*+]|\d+[.)])\s+/.exec(l))) { // Listen (verschachtelt über Einrückung)
      const parse = (base) => {
        const ordered = /\d/.test(/^(\s*)([-*+]|\d+[.)])/.exec(L[i])[2]); const start = ordered ? parseInt(/\d+/.exec(L[i])[0]) : 1;
        let h = ordered ? `<ol${start !== 1 ? ` start="${start}"` : ''}>` : '<ul>';
        while (i < L.length) {
          const mm = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(L[i]); if (!mm || mm[1].length < base) break;
          if (mm[1].length > base) { h = h.replace(/<\/li>$/, '') + parse(mm[1].length) + '</li>'; continue; }
          let text = mm[3]; i++;
          while (i < L.length && L[i].trim() && !/^(\s*)([-*+]|\d+[.)])\s+/.test(L[i]) && /^\s{2,}/.test(L[i])) text += ' ' + L[i++].trim();
          const task = /^\[([ xX])\]\s+(.*)$/.exec(text);
          h += task ? `<li class="task"><input type="checkbox" disabled${task[1] !== ' ' ? ' checked' : ''}> ${inline(task[2])}</li>` : `<li>${inline(text)}</li>`;
          if (i < L.length && !L[i].trim() && i + 1 < L.length && /^(\s*)([-*+]|\d+[.)])\s+/.test(L[i + 1])) i++;
        }
        return h + (ordered ? '</ol>' : '</ul>');
      };
      out += parse(m[1].length); continue;
    }
    const p = []; while (i < L.length && L[i].trim() && !/^(#{1,6}\s|\s*>|\s*(`{3,}|~{3,})|\s*([-*+]|\d+[.)])\s)/.test(L[i]) && !(L[i].includes('|') && i + 1 < L.length && isTableSep(L[i + 1]))) p.push(L[i++]);
    if (!p.length) { p.push(L[i++]); }
    out += `<p>${p.map(inline).join('<br>')}</p>`;
  }
  return out;
}
export function htmlToMd(html) {
  const root = typeof html === 'string' ? Object.assign(document.createElement('div'), { innerHTML: html }) : html;
  const inl = n => [...n.childNodes].map(c => {
    if (c.nodeType === 3) return c.nodeValue.replace(/\s+/g, ' ');
    if (c.nodeType !== 1) return ''; const t = c.tagName, s = inl(c);
    if (/^(B|STRONG)$/.test(t)) return s.trim() ? `**${s}**` : s; if (/^(I|EM)$/.test(t)) return s.trim() ? `*${s}*` : s; if (/^(S|DEL|STRIKE)$/.test(t)) return `~~${s}~~`;
    if (t === 'CODE') return '`' + c.textContent + '`'; if (t === 'A') return `[${s}](${c.getAttribute('href')})`; if (t === 'BR') return '  \n'; if (t === 'IMG') return `![${c.alt || ''}](${c.getAttribute('src')})`;
    return s;
  }).join('');
  const blk = (el, ind = '') => [...el.children].map(c => {
    const t = c.tagName;
    if (/^H[1-6]$/.test(t)) return '#'.repeat(+t[1]) + ' ' + inl(c).trim();
    if (t === 'UL' || t === 'OL') return [...c.children].map((li, k) => { const sub = [...li.children].filter(x => /^(UL|OL)$/.test(x.tagName)); const cl = li.cloneNode(true); cl.querySelectorAll('ul,ol').forEach(x => x.remove()); const cb = li.querySelector(':scope>input[type=checkbox]'); return ind + (t === 'OL' ? `${k + 1}. ` : '- ') + (cb ? `[${cb.checked ? 'x' : ' '}] ` : '') + inl(cl).trim() + sub.map(s => '\n' + blk({ children: [s] }, ind + '  ')).join(''); }).join('\n');
    if (t === 'BLOCKQUOTE') return blk(c.children.length ? c : Object.assign(document.createElement('div'), { innerHTML: `<p>${c.innerHTML}</p>` })).split('\n').map(x => '> ' + x).join('\n');
    if (t === 'PRE') return '```' + (c.dataset.lang || '') + '\n' + c.textContent.replace(/\n$/, '') + '\n```';
    if (t === 'HR') return '---';
    if (t === 'TABLE') { const rows = [...c.rows].map(r => [...r.cells].map(x => inl(x).trim().replace(/\|/g, '\\|'))); if (!rows.length) return ''; return [`| ${rows[0].join(' | ')} |`, `|${rows[0].map(() => ' --- ').join('|')}|`, ...rows.slice(1).map(r => `| ${r.join(' | ')} |`)].join('\n'); }
    if (t === 'DIV' && c.querySelector('table,p,h1,h2,ul')) return blk(c, ind);
    return inl(c).trim();
  }).filter(Boolean).join('\n\n');
  return blk(root) + '\n';
}
const OK = new Set('A ABBR B BLOCKQUOTE BR CODE DEL DIV EM H1 H2 H3 H4 H5 H6 HR I IMG INS LI MARK NAV OL P PRE S SPAN STRIKE STRONG SUB SUP TABLE TBODY TD TH THEAD TR U UL FONT INPUT'.split(' '));
const ATTR = { SPAN: ['class', 'data-cid'], SUP: ['class', 'data-text', 'contenteditable'], NAV: ['class', 'contenteditable'], HR: ['class', 'data-pb'], INS: ['data-t'], DEL: ['data-t'], A: ['href', 'title', 'data-toc', 'class'], IMG: ['src', 'alt', 'width', 'height'], TD: ['colspan', 'rowspan'], TH: ['colspan', 'rowspan'], OL: ['start'], FONT: ['color'], INPUT: ['type', 'checked', 'disabled'], PRE: ['data-lang'] };
export function sanitize(html) {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const walk = n => {
    for (const c of [...n.childNodes]) {
      if (c.nodeType === 8) { c.remove(); continue; }
      if (c.nodeType !== 1) continue;
      if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|META|LINK|TITLE|NOSCRIPT|TEMPLATE|FORM|BUTTON|SELECT|TEXTAREA|SVG|MATH)$/.test(c.tagName)) { c.remove(); continue; }
      if (!OK.has(c.tagName)) { walk(c); c.replaceWith(...c.childNodes); continue; }
      if (c.tagName === 'INPUT' && c.getAttribute('type') !== 'checkbox') { c.remove(); continue; }
      const keep = ATTR[c.tagName] || [];
      for (const a of [...c.attributes]) {
        if (a.name === 'style') { const s = c.style, keepP = ['text-align', 'color', 'font-weight', 'max-width', 'background-color', 'line-height', 'margin-left', 'margin-right', 'margin-top', 'margin-bottom', 'font-size', 'font-family', 'font-style', 'text-decoration', 'text-indent', 'letter-spacing', 'text-transform', 'vertical-align', 'width', 'height', 'padding', 'border', 'border-collapse', 'column-count', 'hyphens']; const kv = keepP.map(k => [k, s.getPropertyValue(k)]).filter(([, v]) => v && !/url\(|expression|javascript|@import/i.test(v)); c.removeAttribute('style'); for (const [k, v] of kv) c.style.setProperty(k, v); continue; }
        if (!keep.includes(a.name)) c.removeAttribute(a.name);
      }
      if (c.hasAttribute('href')) c.setAttribute('href', safeUrl(c.getAttribute('href')));
      if (c.hasAttribute('src')) c.setAttribute('src', safeUrl(c.getAttribute('src')));
      walk(c);
    }
  };
  walk(doc.body); return doc.body.innerHTML;
}
