import { useState } from "react";
import { Icon } from "./icons";

// Markdown wie in der App: Fett als gelber Textmarker, nummerierte Abzeichen, Zitat mit lila Balken,
// Tabellenkopf hellgelb über die volle Breite, Code mit Kopieren-Knopf. Ohne innerHTML.

function inline(text, key = "i") {
  const out = [];
  const rx = /(`[^`]+`)|(\*\*[^*]+\*\*|__[^_]+__)|(\*[^*\s][^*]*\*|_[^_\s][^_]*_)|(\[[^\]]+\]\((https?:\/\/[^)\s]+)\))|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?])/g;
  let last = 0;
  let m;
  let i = 0;
  while ((m = rx.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = `${key}-${i++}`;
    if (m[1]) out.push(<code key={k} className="md-code">{m[1].slice(1, -1)}</code>);
    else if (m[2]) out.push(<strong key={k} className="md-bold">{inline(m[2].slice(2, -2), k)}</strong>);
    else if (m[3]) out.push(<em key={k}>{inline(m[3].slice(1, -1), k)}</em>);
    else if (m[4]) {
      const label = m[4].slice(1, m[4].indexOf("]("));
      out.push(<a key={k} href={m[5]} target="_blank" rel="noopener noreferrer" className="md-link">{label}</a>);
    } else if (m[6]) out.push(<a key={k} href={m[6]} target="_blank" rel="noopener noreferrer" className="md-link">{m[6].replace(/^https?:\/\//, "")}</a>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function parse(src) {
  const lines = String(src || "").replace(/\r/g, "").split("\n");
  const blocks = [];
  let i = 0;
  const isTableSep = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
  const cells = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      const lang = line.trim().slice(3).trim();
      const body = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) body.push(lines[i++]);
      i++;
      blocks.push({ t: "code", lang, text: body.join("\n") });
      continue;
    }
    if (!line.trim()) { i++; continue; }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) { blocks.push({ t: "h", level: h[1].length, text: h[2] }); i++; continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { blocks.push({ t: "hr" }); i++; continue; }
    if (line.trim().startsWith("|") && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(cells(lines[i++]));
      blocks.push({ t: "table", head, rows });
      continue;
    }
    if (/^\s*>/.test(line)) {
      const body = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, ""));
      blocks.push({ t: "quote", text: body.join("\n") });
      continue;
    }
    const li = /^(\s*)([-*•]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) {
      const ordered = /\d/.test(li[2]);
      const items = [];
      while (i < lines.length) {
        const m = /^(\s*)([-*•]|\d+[.)])\s+(.*)$/.exec(lines[i]);
        if (m && /\d/.test(m[2]) === ordered && m[1].length < 2) {
          items.push({ n: ordered ? parseInt(m[2], 10) : null, text: m[3] });
          i++;
        } else if (items.length && lines[i].trim() && /^\s{2,}/.test(lines[i])) {
          // Eingerückte Folgezeile gehört zum Punkt davor.
          items[items.length - 1].text += "\n" + lines[i].trim();
          i++;
        } else break;
      }
      blocks.push({ t: ordered ? "ol" : "ul", items });
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4})\s|^\s*```|^\s*>|^(\s*)([-*•]|\d+[.)])\s+/.test(lines[i]) && !(lines[i].trim().startsWith("|") && i + 1 < lines.length && isTableSep(lines[i + 1]))) {
      para.push(lines[i++]);
    }
    if (!para.length) { para.push(lines[i++]); }
    blocks.push({ t: "p", text: para.join("\n") });
  }
  return blocks;
}

function multiline(text, key) {
  return text.split("\n").flatMap((l, j) => (j ? [<br key={`${key}-br${j}`} />, ...inline(l, `${key}-${j}`)] : inline(l, `${key}-${j}`)));
}

function CodeBlock({ lang, text }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="md-pre">
      <div className="md-pre-bar">
        <span>{lang || "Code"}</span>
        <button type="button" onClick={() => { navigator.clipboard?.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1400); }}>
          <Icon name={copied ? "check" : "copy"} size={15} /> {copied ? "Kopiert" : "Kopieren"}
        </button>
      </div>
      <pre><code>{text}</code></pre>
    </div>
  );
}

export function Markdown({ text }) {
  const blocks = parse(text);
  return (
    <div className="md">
      {blocks.map((b, k) => {
        switch (b.t) {
          case "h": return b.level <= 2 ? <h3 key={k} className="md-h">{inline(b.text, k)}</h3> : <h4 key={k} className="md-h4">{inline(b.text, k)}</h4>;
          case "hr": return <hr key={k} className="md-hr" />;
          case "code": return <CodeBlock key={k} lang={b.lang} text={b.text} />;
          case "quote": return <blockquote key={k} className="md-quote">{multiline(b.text, k)}</blockquote>;
          case "table":
            return (
              <div key={k} className="md-table-wrap">
                <table className="md-table">
                  <thead><tr>{b.head.map((c, j) => <th key={j}>{inline(c, `${k}h${j}`)}</th>)}</tr></thead>
                  <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((c, x) => <td key={x}>{inline(c, `${k}r${j}${x}`)}</td>)}</tr>)}</tbody>
                </table>
              </div>
            );
          case "ol":
            return (
              <ol key={k} className="md-ol">
                {b.items.map((it, j) => (
                  <li key={j}><span className="md-num">{it.n ?? j + 1}</span><span className="md-li-text">{multiline(it.text, `${k}-${j}`)}</span></li>
                ))}
              </ol>
            );
          case "ul":
            return (
              <ul key={k} className="md-ul">
                {b.items.map((it, j) => <li key={j}><span className="md-dot" /><span className="md-li-text">{multiline(it.text, `${k}-${j}`)}</span></li>)}
              </ul>
            );
          default: return <p key={k} className="md-p">{multiline(b.text, k)}</p>;
        }
      })}
    </div>
  );
}

/** Text fürs Vorlesen: Markdown, Links und Code entfernen. */
export function speakable(s) {
  return String(s || "")
    .replace(/```[\s\S]*?```/g, " Den Code siehst du im Chat. ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_`#>|]/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}
