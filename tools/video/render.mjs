// Final render: node render.mjs --out out/video.mp4 [--audio file] [--fps 30] [--scale 1] [--workers 4] [--start 0] [--end 186.4] [--crf 17]
import { createRequire } from "module";
import fs from "fs";
import path from "path";
import { spawn, spawnSync } from "child_process";
import { fileURLToPath } from "url";
const require = createRequire(import.meta.url);
const { chromium } = require("/opt/node-tools/node_modules/playwright");
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i >= 0 ? process.argv[i + 1] : d; };
const fps = +arg("fps", 30), scale = +arg("scale", 1), workers = +arg("workers", 4), crf = arg("crf", "17");
const t0 = +arg("start", 0), t1 = +arg("end", 186.4);
const out = path.resolve(arg("out", path.join(here, "out", "video.mp4")));
const audio = arg("audio", "");
const grab = arg("grab", "jpeg"); // jpeg | png
const W = Math.round(1920 * scale), H = Math.round(1080 * scale);
const nFrames = Math.round((t1 - t0) * fps), first = Math.round(t0 * fps);
const tmp = path.join(path.dirname(out), "segments_" + path.basename(out, ".mp4"));
fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });

async function worker(k, a, b) { // frames [a, b)
  const seg = path.join(tmp, `seg_${String(k).padStart(2, "0")}.mp4`);
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", grab === "png" ? "png" : "mjpeg", "-i", "-",
    "-c:v", "libx264", "-preset", "medium", "-crf", crf, "-pix_fmt", "yuv420p", "-g", String(fps * 2), "-bf", "2", "-movflags", "+faststart", seg], { stdio: ["pipe", "inherit", "inherit"] });
  const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--no-sandbox", "--disable-dev-shm-usage", "--force-color-profile=srgb", "--font-render-hinting=none"] });
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on("pageerror", (e) => console.log(`[w${k}] pageerror`, e.message));
  await page.goto(`file://${here}/video.html?mode=render&scale=${scale}`);
  await page.waitForFunction(() => window.__ready);
  const started = Date.now();
  for (let i = a; i < b; i++) {
    const t = i / fps;
    const url = await page.evaluate(([t, png]) => { window.renderFrame(t); return document.getElementById("c").toDataURL(png ? "image/png" : "image/jpeg", 0.96); }, [t, grab === "png"]);
    const buf = Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    if ((i - a) % 100 === 0) {
      const done = i - a + 1, el = (Date.now() - started) / 1000;
      console.log(`[w${k}] ${done}/${b - a} frames, ${(el / done).toFixed(2)} s/frame, eta ${(((b - a - done) * el) / done / 60).toFixed(1)} min`);
    }
  }
  ff.stdin.end(); await new Promise((r) => ff.on("close", r)); await browser.close();
  return seg;
}

const per = Math.ceil(nFrames / workers), jobs = [];
for (let k = 0; k < workers; k++) { const a = first + k * per, b = Math.min(first + nFrames, a + per); if (a < b) jobs.push(worker(k, a, b)); }
const segs = await Promise.all(jobs);
fs.writeFileSync(path.join(tmp, "list.txt"), segs.map((s) => `file '${s}'`).join("\n"));
const args = ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", path.join(tmp, "list.txt")];
if (audio) args.push("-ss", String(t0), "-i", audio, "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-shortest");
else args.push("-c:v", "copy");
args.push("-movflags", "+faststart", out);
const r = spawnSync("ffmpeg", args, { stdio: "inherit" });
console.log("done", out, r.status === 0 ? "ok" : "ffmpeg failed", fs.statSync(out).size / 1e6, "MB");
