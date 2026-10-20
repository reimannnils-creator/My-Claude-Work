// Bundles page.html + villager_dsp.js + the EQ curves into ONE file.
//   node web/speech/build.mjs                    -> web/dist/villager-sprache.html (loads Piper + voices from the internet)
//   node web/speech/build.mjs --offline FOLDER   -> web/dist/villager-sprache-offline.html (everything embedded, ~55 MB)
// FOLDER is made by: python tools/prepare_offline_assets.py FOLDER
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const offIdx = args.indexOf("--offline");
const offline = offIdx >= 0 ? args[offIdx + 1] : null;

const dsp = readFileSync(join(here, "villager_dsp.js"), "utf-8").replace(/^export\s+/gm, "");
const eq = JSON.parse(readFileSync(join(here, "eq_curves.json"), "utf-8"));
let html = readFileSync(join(here, "page.html"), "utf-8");
html = html.replace("/*__DSP__*/", () => dsp)
  .replace("__EQ_EN__", JSON.stringify(eq.en))
  .replace("__EQ_DE__", JSON.stringify(eq.de))
  .replace("__VN_MODEL__", () => {
    const f = join(here, "..", "..", "villagertts", "data", "vn_model.json");
    if (!existsSync(f)) return "null";
    const m = JSON.parse(readFileSync(f, "utf-8"));
    const keep = ["sr", "frame_ms", "nfft", "n_mel", "n_cep", "ctx", "in_mean", "in_std", "out_mean", "out_std", "W", "b", "ap_edges", "ap_delta", "prosody"];
    return JSON.stringify(Object.fromEntries(keep.filter((k) => k in m).map((k) => [k, m[k]])));
  });

const inlineScript = (code) => "<script>\n" + code.replace(/<\/script/gi, "<\\/script") + "\n</script>";
let outName;
// the English villager voice (fine-tuned, packed: villagertts/data/voice_villager_en.*) is in both builds
const DATA = join(here, "..", "..", "villagertts", "data");
const vnBlocks = [];
const block = (name, raw, gzip, alreadyGz = false) => {
  const data = gzip && !alreadyGz ? gzipSync(raw, { level: 9 }) : raw;
  const b64 = data.toString("base64").replace(/.{1,4096}/g, "$&\n");
  return `<script type="application/x-gzip-base64" id="asset-${name}" data-gzip="${gzip ? 1 : 0}">\n${b64}</script>`;
};
vnBlocks.push(block("vn_en.config.json", readFileSync(join(DATA, "voice_villager_en.config.json")), true));
vnBlocks.push(block("vn_en.json", readFileSync(join(DATA, "voice_villager_en.json")), true));
vnBlocks.push(block("vn_en.skel.onnx", readFileSync(join(DATA, "voice_villager_en.skel.onnx.gz")), true, true));
vnBlocks.push(block("vn_en.q8", readFileSync(join(DATA, "voice_villager_en.q8")), true));
if (!offline) {
  html = html.replace("<!--__ORT_SCRIPT__-->", '<script src="https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/ort.min.js"></script>')
    .replace("<!--__ASSETS__-->", () => vnBlocks.join("\n"));
  outName = "villager-sprache.html";
} else {
  const read = (n) => readFileSync(join(offline, n));
  const blocks = [];
  const add = (name, gzip = true) => {
    const raw = read(name);
    const data = gzip ? gzipSync(raw, { level: 9 }) : raw;
    const b64 = data.toString("base64").replace(/.{1,4096}/g, "$&\n");
    blocks.push(`<script type="application/x-gzip-base64" id="asset-${name}" data-gzip="${gzip ? 1 : 0}">\n${b64}</script>`);
  };
  for (const n of ["ort-wasm-simd.wasm", "piper_phonemize.wasm", "piper_phonemize.data"]) add(n);
  for (const lang of ["de"]) {          // English is the embedded villager voice (vnBlocks)
    add(`voice_${lang}.config.json`); add(`voice_${lang}.json`); add(`voice_${lang}.skel.onnx`);
    add(`voice_${lang}.q8`);
  }
  html = html.replace("<!--__ORT_SCRIPT__-->", () => inlineScript(read("ort.min.js").toString("utf-8")) + "\n" + inlineScript(read("piper_phonemize.js").toString("utf-8")))
    .replace("<!--__ASSETS__-->", () => blocks.concat(vnBlocks).join("\n"))
    .replace("/*__OFFLINE__*/false", "true");
  outName = "villager-sprache-offline.html";
}
mkdirSync(join(here, "..", "dist"), { recursive: true });
const out = join(here, "..", "dist", outName);
writeFileSync(out, html);
console.log(out, (html.length / 1e6).toFixed(1) + " MB");
