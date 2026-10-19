// Bundles web/index.html + web/src/*.js into ONE self-contained file: web/dist/villager-tts.html
// (modules inlined, no network access, no external scripts, fonts or stylesheets).
//
//   node web/build.mjs
//
// The bundler understands exactly the module syntax used in src/: named imports
// (`import { a, b as c } from "./x.js"`, `import * as ns from "./x.js"`) and `export` in front of
// const/let/function/class declarations. Every module becomes a function scope, so names in
// different files cannot clash.

import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { syncFit } from "./sync_fit.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const srcDir = join(here, "src");
const ENTRY = "app.js";

const IMPORT_RE = /^import\s+(?:\*\s+as\s+(\w+)|\{([^}]*)\})\s+from\s+["']\.\/([\w.-]+)["'];?[ \t]*$/gm;
const EXPORT_RE = /^export\s+(async\s+function\*?|function\*?|class|const|let|var)\s+([A-Za-z_$][\w$]*)/gm;

function parseModule(name) {
  let code = readFileSync(join(srcDir, name), "utf-8");
  for (const bad of [/^export\s+default\b/m, /^export\s*\{/m, /^export\s*\*/m, /^import\s*["']/m, /\bimport\.meta\b/, /\bimport\s*\(/]) {
    if (bad.test(code)) throw new Error(`${name}: nicht unterstützte Modul-Syntax (${bad})`);
  }
  const deps = [];
  code = code.replace(IMPORT_RE, (_m, ns, names, file) => {
    if (!deps.includes(file)) deps.push(file);
    if (ns) return `const ${ns} = __modules[${JSON.stringify(file)}];`;
    const parts = names.split(",").map((s) => s.trim()).filter(Boolean)
      .map((s) => s.replace(/^(\w+)\s+as\s+(\w+)$/, "$1: $2"));
    return `const { ${parts.join(", ")} } = __modules[${JSON.stringify(file)}];`;
  });
  if (/^import\s/m.test(code)) throw new Error(`${name}: ein import wurde nicht erkannt`);
  const exports = [];
  code = code.replace(EXPORT_RE, (_m, kind, id) => {
    exports.push(id);
    return `${kind} ${id}`;
  });
  if (/^export\b/m.test(code)) throw new Error(`${name}: ein export wurde nicht erkannt`);
  return { name, code, deps, exports };
}

function collect(entry) {
  const order = [];
  const seen = new Map();
  const visit = (name, stack) => {
    if (stack.includes(name)) throw new Error(`Zirkulärer Import: ${[...stack, name].join(" -> ")}`);
    if (seen.has(name)) return;
    const mod = parseModule(name);
    seen.set(name, mod);
    for (const d of mod.deps) visit(d, [...stack, name]);
    order.push(mod);
  };
  visit(entry, []);
  return order;
}

export function buildBundle() {
  const mods = collect(ENTRY);
  const parts = ['"use strict";', "const __modules = Object.create(null);"];
  for (const m of mods) {
    const ret = m.exports.length ? `\n  return { ${m.exports.join(", ")} };` : "";
    parts.push(`// ---- ${m.name}\n__modules[${JSON.stringify(m.name)}] = (() => {\n${m.code}${ret}\n})();`);
  }
  const js = parts.join("\n\n");
  new Function(js); // syntax check (also catches a top-level `await` that slipped into a module)
  return { js, modules: mods.map((m) => m.name) };
}

export function build() {
  const fit = syncFit();
  const { js, modules } = buildBundle();
  const html = readFileSync(join(here, "index.html"), "utf-8");
  const tag = '<script type="module" src="./src/app.js"></script>';
  if (!html.includes(tag)) throw new Error(`index.html: ${tag} nicht gefunden`);
  const safe = js.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");
  const out = html.replace(tag, () => `<script>\n${safe}\n</script>`);
  mkdirSync(join(here, "dist"), { recursive: true });
  const file = join(here, "dist", "villager-tts.html");
  writeFileSync(file, out);
  const artifactFile = join(here, "dist", "villager-tts.artifact.html");
  writeFileSync(artifactFile, toArtifactPage(out));
  return { file, artifactFile, bytes: statSync(file).size, modules, fitEntries: fit.entries };
}

/**
 * The same page without the document skeleton (<!doctype>, <html>, <head>, <body>): the artifact host
 * wraps the file itself, so only <title>, <meta>, <style>, the body content and the script remain.
 */
export function toArtifactPage(html) {
  const title = /<title>([\s\S]*?)<\/title>/.exec(html);
  const style = /<style>([\s\S]*?)<\/style>/.exec(html);
  const body = /<body>([\s\S]*)<\/body>/.exec(html);
  if (!title || !style || !body) throw new Error("index.html: title/style/body nicht gefunden");
  return [
    `<title>${title[1]}</title>`,
    '<meta name="claude:viewport-fit-sides" content="cover">',
    `<style>${style[1]}</style>`,
    body[1].trim(),
    "",
  ].join("\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const r = build();
  console.log(`geschrieben: ${r.file}`);
  console.log(`geschrieben: ${r.artifactFile} (ohne Dokument-Gerüst, für Artifact-Hosts)`);
  console.log(`  ${(r.bytes / 1024).toFixed(1)} KB, Module: ${r.modules.join(", ")}`);
  if (r.fitEntries) console.log(`  Event-Feinabstimmung: ${r.fitEntries} Einträge eingebettet`);
}
