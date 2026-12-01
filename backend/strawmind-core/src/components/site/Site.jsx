import { Link } from "@tanstack/react-router";

// Gemeinsame Bausteine der Webseiten von StrawMind (Startseite, Rechtstexte, Umfragen).

export const BRAND_GRADIENT = "linear-gradient(135deg, #f97316 0%, #ec4899 52%, #a855f7 100%)";

export function Wordmark({ className = "" }) {
  return (
    <Link to="/" className={`inline-flex items-center gap-2 ${className}`} aria-label="StrawMind Startseite">
      <span aria-hidden="true" className="h-7 w-7 rounded-[9px]" style={{ background: BRAND_GRADIENT }} />
      <span className="text-[19px] font-semibold tracking-[-0.02em] text-foreground">StrawMind</span>
    </Link>
  );
}

export function SiteShell({ children, narrow = true }) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border/70">
        <div className={`mx-auto flex h-16 items-center justify-between px-5 ${narrow ? "max-w-3xl" : "max-w-5xl"}`}>
          <Wordmark />
          <nav className="flex items-center gap-5 text-sm text-muted-foreground">
            <Link to="/support" className="hover:text-foreground">Hilfe</Link>
            <Link to="/login" className="hover:text-foreground">Anmelden</Link>
          </nav>
        </div>
      </header>
      <main className={`mx-auto w-full flex-1 px-5 py-10 ${narrow ? "max-w-3xl" : "max-w-5xl"}`}>{children}</main>
      <footer className="border-t border-border/70">
        <div className={`mx-auto flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-6 text-sm text-muted-foreground ${narrow ? "max-w-3xl" : "max-w-5xl"}`}>
          <span>© {new Date().getFullYear()} StrawMind</span>
          <Link to="/impressum" className="hover:text-foreground">Impressum</Link>
          <Link to="/datenschutz" className="hover:text-foreground">Datenschutz</Link>
          <Link to="/support" className="hover:text-foreground">Hilfe & Kontakt</Link>
        </div>
      </footer>
    </div>
  );
}

function inline(text) {
  // **fett** und Links [Text](https://…) – alles andere als reiner Text.
  const parts = [];
  const re = /(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:[^)]+\))/g;
  let last = 0;
  let m;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) parts.push(<strong key={i++} className="font-semibold text-foreground">{tok.slice(2, -2)}</strong>);
    else {
      const [, label, href] = tok.match(/\[([^\]]+)\]\(([^)]+)\)/);
      parts.push(<a key={i++} href={href} className="text-[#db2777] underline-offset-2 hover:underline" rel="noopener noreferrer">{label}</a>);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

// Kleiner Markdown-Leser für Rechtstexte: ## Überschriften, - Listen, Absätze mit Zeilenumbrüchen.
export function Prose({ text }) {
  const blocks = String(text || "").replace(/\r/g, "").split(/\n{2,}/);
  return (
    <div className="space-y-5 text-[15px] leading-7 text-muted-foreground">
      {blocks.map((block, bi) => {
        const lines = block.split("\n").filter((l) => l.trim().length);
        const out = [];
        let list = [];
        const flush = () => {
          if (list.length) out.push(<ul key={`l${out.length}`} className="list-disc space-y-1.5 pl-5">{list.map((li, k) => <li key={k}>{inline(li)}</li>)}</ul>);
          list = [];
        };
        const para = [];
        const flushPara = () => {
          if (para.length) out.push(<p key={`p${out.length}`}>{para.map((p, k) => <span key={k}>{inline(p)}{k < para.length - 1 && <br />}</span>)}</p>);
          para.length = 0;
        };
        for (const line of lines) {
          const h = line.match(/^#{2,3}\s+(.*)$/);
          const li = line.match(/^\s*[-*]\s+(.*)$/);
          if (h) { flush(); flushPara(); out.push(<h2 key={`h${out.length}`} className="pt-2 text-lg font-semibold tracking-[-0.01em] text-foreground">{h[1]}</h2>); }
          else if (li) { flushPara(); list.push(li[1]); }
          else { flush(); para.push(line); }
        }
        flush();
        flushPara();
        return <section key={bi} className="space-y-3">{out}</section>;
      })}
    </div>
  );
}
