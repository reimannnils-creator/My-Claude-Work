// Schriften: Liste, Anwenden, Vorschau. Standard: JetBrains Mono.
export const FONTS = [
  { id: 'jetbrains-mono', label: 'JetBrains Mono', family: '"JetBrains Mono"', kind: 'mono' },
  { id: 'junicode', label: 'Junicode', family: '"Junicode"', kind: 'serif' },
  { id: 'geist-mono', label: 'Geist Mono', family: '"Geist Mono"', kind: 'mono' },
  { id: 'ibm-plex-mono', label: 'IBM Plex Mono', family: '"IBM Plex Mono"', kind: 'mono' },
  { id: 'fira-code', label: 'Fira Code', family: '"Fira Code"', kind: 'mono' },
  { id: 'inter', label: 'Inter', family: '"Inter"', kind: 'sans' },
  { id: 'geist-sans', label: 'Geist', family: '"Geist"', kind: 'sans' },
  { id: 'ibm-plex-sans', label: 'IBM Plex Sans', family: '"IBM Plex Sans"', kind: 'sans' },
  { id: 'atkinson', label: 'Atkinson Hyperlegible Next', family: '"Atkinson Hyperlegible Next"', kind: 'sans' },
  { id: 'space-grotesk', label: 'Space Grotesk', family: '"Space Grotesk"', kind: 'sans' },
  { id: 'dm-sans', label: 'DM Sans', family: '"DM Sans"', kind: 'sans' },
  { id: 'manrope', label: 'Manrope', family: '"Manrope"', kind: 'sans' },
  { id: 'source-serif', label: 'Source Serif 4', family: '"Source Serif 4"', kind: 'serif' },
  { id: 'newsreader', label: 'Newsreader', family: '"Newsreader"', kind: 'serif' },
  { id: 'fraunces', label: 'Fraunces', family: '"Fraunces"', kind: 'serif' },
  { id: 'lora', label: 'Lora', family: '"Lora"', kind: 'serif' },
  { id: 'ibm-plex-serif', label: 'IBM Plex Serif', family: '"IBM Plex Serif"', kind: 'serif' },
  { id: 'system', label: 'System', family: 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', kind: 'sans' },
];
export const DEFAULT_FONT = 'jetbrains-mono';
export const getFont = id => FONTS.find(f => f.id === id) || FONTS[0];
const fallback = k => k === 'mono' ? 'ui-monospace,"SF Mono",Consolas,monospace' : k === 'serif' ? 'ui-serif,Georgia,serif' : 'system-ui,sans-serif';
export const stack = id => { const f = getFont(id); return `${f.family},${fallback(f.kind)}`; };
// ui: Oberfläche, chat: Nachrichten, code: Codeblöcke
export function applyFont({ ui, chat, code } = {}) {
  const r = document.documentElement.style;
  r.setProperty('--font-ui', stack(ui || DEFAULT_FONT));
  r.setProperty('--font-chat', stack(chat || DEFAULT_FONT));
  r.setProperty('--mono', stack(code || 'jetbrains-mono'));
}
export async function fontLoaded(id) { try { await document.fonts.load(`16px ${getFont(id).family}`); return document.fonts.check(`16px ${getFont(id).family}`); } catch { return false; } }
