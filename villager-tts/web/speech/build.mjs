// Bundles page.html + villager_dsp.js + the EQ curves into ONE file: web/dist/villager-sprache.html
//   node web/speech/build.mjs
// The page loads Piper (onnxruntime-web, phonemizer) from CDNs and the voice models from Hugging Face.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dsp = readFileSync(join(here, "villager_dsp.js"), "utf-8").replace(/^export\s+/gm, "");
const eq = JSON.parse(readFileSync(join(here, "eq_curves.json"), "utf-8"));
let html = readFileSync(join(here, "page.html"), "utf-8");
html = html.replace("/*__DSP__*/", () => dsp)
  .replace("__EQ_EN__", JSON.stringify(eq.en))
  .replace("__EQ_DE__", JSON.stringify(eq.de));
mkdirSync(join(here, "..", "dist"), { recursive: true });
const out = join(here, "..", "dist", "villager-sprache.html");
writeFileSync(out, html);
console.log(out, (html.length / 1024).toFixed(0) + " KB");
