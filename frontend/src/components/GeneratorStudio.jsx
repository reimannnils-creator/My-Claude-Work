import React, { useEffect, useState } from "react";
import {
  Sparkles,
  Dices,
  Download,
  Eye,
  Layers,
  Sliders,
  Trash2,
  Wand2,
  Clock,
  CheckCircle2,
} from "lucide-react";
import SketchCanvas from "./SketchCanvas";

const PROMPT_PRESETS = [
  "Verschneite Alpengipfel am Bergsee bei Sonnenuntergang mit Sonne und Spiegelung",
  "Cyberpunk Stadt Skyline bei Nacht mit leuchtenden Neonlichtern am Wasser",
  "Ringplanet Saturn im tiefen Weltraum mit violettem Galaxie Nebel und Sternen",
  "Nordlichter Aurora über dunklem Tannenwald am ruhigen See im Winter",
  "Vulkanausbruch mit glühender roter Lava am Ozean unter dramatischem Sturm",
  "Tropischer Palmenstrand am türkisen Meer bei sonnigem Tag mit Wolken",
  "Sandwüste mit Pyramiden zur goldenen Stunde unter warmem Himmel",
  "Geometrisches Synthwave Kristall Prisma mit Neon Gitter und Retro Sonne",
];

export default function GeneratorStudio({ onGenerated }) {
  const [prompt, setPrompt] = useState(PROMPT_PRESETS[0]);
  const [negativePrompt, setNegativePrompt] = useState("");
  const [mode, setMode] = useState("txt2img"); // txt2img | img2img
  const [sketchDataUrl, setSketchDataUrl] = useState(null);
  const [strength, setStrength] = useState(0.72);

  const [sampler, setSampler] = useState("heun");
  const [steps, setSteps] = useState(24);
  const [guidanceScale, setGuidanceScale] = useState(4.5);
  const [seedInput, setSeedInput] = useState("42");
  const [useSuperRes, setUseSuperRes] = useState(true);

  const [isGenerating, setIsGenerating] = useState(false);
  const [liveStreamStep, setLiveStreamStep] = useState(null);
  const [error, setError] = useState("");

  const [result, setResult] = useState(null);
  const [showRaw64, setShowRaw64] = useState(false);
  const [selectedFrameIdx, setSelectedFrameIdx] = useState(null);
  const [frameViewMode, setFrameViewMode] = useState("xt"); // xt | x0
  const [selectedAttnToken, setSelectedAttnToken] = useState(null);
  const [gallery, setGallery] = useState([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const fetchGallery = async () => {
    try {
      const r = await fetch("/api/gallery");
      if (r.ok) {
        const data = await r.json();
        setGallery(data.items || []);
      }
    } catch {
      // ignore initial network hiccup
    }
  };

  useEffect(() => {
    fetchGallery();
  }, []);

  const randomizeSeed = () => {
    setSeedInput(String(Math.floor(Math.random() * 999999)));
  };

  const runGeneration = async (overridePrompt, overrideSeed) => {
    const activePrompt = (overridePrompt ?? prompt).trim();
    if (!activePrompt) {
      setError("Bitte gib zuerst einen Bild-Prompt ein, um die Diffusion zu starten.");
      return;
    }

    setError("");
    setIsGenerating(true);
    setSelectedFrameIdx(null);
    setSelectedAttnToken(null);
    setShowRaw64(false);

    const parsedSeed =
      overrideSeed !== undefined
        ? overrideSeed
        : seedInput.trim() === ""
        ? null
        : Number(seedInput);

    const payload = {
      prompt: activePrompt,
      negative_prompt: negativePrompt,
      steps,
      guidance_scale: guidanceScale,
      sampler,
      seed: Number.isFinite(parsedSeed) ? parsedSeed : null,
      use_super_res: useSuperRes,
      init_image_data_url: mode === "img2img" ? sketchDataUrl : null,
      strength,
      save_gallery: true,
    };

    try {
      const response = await fetch("/api/generate/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok || !response.body) {
        // Fallback to standard JSON endpoint
        const fallback = await fetch("/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!fallback.ok) {
          throw new Error(`Generierung fehlgeschlagen (HTTP ${fallback.status})`);
        }
        const json = await fallback.json();
        setResult(json);
        setLiveStreamStep(null);
        fetchGallery();
        if (onGenerated) onGenerated();
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const evt of events) {
          const line = evt.trim();
          if (!line.startsWith("data:")) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          const parsed = JSON.parse(jsonStr);
          if (parsed.type === "step") {
            setLiveStreamStep(parsed);
          } else if (parsed.type === "complete") {
            setResult(parsed.result);
            setLiveStreamStep(null);
            fetchGallery();
            if (onGenerated) onGenerated();
          } else if (parsed.type === "error") {
            throw new Error(parsed.message || "Fehler im Diffusions-Solver");
          }
        }
      }
    } catch (err) {
      setError(
        err.message ||
          "Die Verbindung zum PyTorch-Backend wurde unterbrochen. Bitte versuche es erneut."
      );
      setLiveStreamStep(null);
    } finally {
      setIsGenerating(false);
    }
  };

  // Auto-generate an initial live sample on first mount if none exists yet
  useEffect(() => {
    runGeneration(PROMPT_PRESETS[0], 42);
  }, []);

  const handleDeleteGallery = async (id) => {
    try {
      const r = await fetch(`/api/gallery/${id}`, { method: "DELETE" });
      if (r.ok) {
        const data = await r.json();
        setGallery(data.items || []);
      }
    } finally {
      setConfirmDeleteId(null);
    }
  };

  const activeFrame =
    selectedFrameIdx !== null && result?.trajectory?.[selectedFrameIdx]
      ? result.trajectory[selectedFrameIdx]
      : null;

  const activeAttnObj =
    selectedAttnToken && result?.attention_maps
      ? result.attention_maps.find((m) => m.token === selectedAttnToken)
      : null;

  const displayedImageUrl = isGenerating && liveStreamStep
    ? liveStreamStep.preview_url
    : activeFrame
    ? frameViewMode === "xt"
      ? activeFrame.xt_url
      : activeFrame.x0_url
    : showRaw64 && result
    ? result.image_64_url
    : result?.image_url;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Controls */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runGeneration();
          }}
          className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-5 shadow-xl"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <Wand2 className="w-4 h-4 text-emerald-400" />
              Konditionierte Diffusions-Steuerung
            </h2>
            <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5">
              <button
                type="button"
                onClick={() => setMode("txt2img")}
                className={`cursor-pointer px-3 py-1.5 rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  mode === "txt2img"
                    ? "bg-emerald-500 text-slate-950 font-semibold"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Text → Bild
              </button>
              <button
                type="button"
                onClick={() => setMode("img2img")}
                className={`cursor-pointer px-3 py-1.5 rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  mode === "img2img"
                    ? "bg-emerald-500 text-slate-950 font-semibold"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Skizze → Bild
              </button>
            </div>
          </div>

          {/* Prompt */}
          <div>
            <label htmlFor="diffusion-prompt" className="block text-sm font-medium text-slate-200 mb-1.5">
              Bild-Prompt (Deutsch oder Englisch, kompositionell)
            </label>
            <textarea
              id="diffusion-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="z. B. Verschneite Berge am See unter Nordlichtern und Vollmond…"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            />
            <div className="mt-2">
              <span className="block text-xs text-slate-300 mb-1.5">Schnellauswahl-Szenen:</span>
              <div className="flex flex-wrap gap-1.5">
                {PROMPT_PRESETS.slice(0, 6).map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setPrompt(preset)}
                    className="cursor-pointer text-left rounded-lg border border-slate-700/90 bg-slate-800/80 hover:bg-slate-800 px-2.5 py-1 text-xs text-slate-200 transition-colors truncate max-w-[220px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                    title={preset}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Negative Prompt */}
          <div>
            <label htmlFor="negative-prompt" className="block text-xs font-medium text-slate-300 mb-1">
              Negativ-Prompt (Classifier-Free Guidance Gegenpol, optional)
            </label>
            <input
              id="negative-prompt"
              type="text"
              value={negativePrompt}
              onChange={(e) => setNegativePrompt(e.target.value)}
              placeholder="z. B. Nacht, Dunkel, Sturm, Nebel…"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            />
          </div>

          {mode === "img2img" && (
            <div className="space-y-3">
              <SketchCanvas onChangeDataUrl={setSketchDataUrl} />
              <div>
                <label htmlFor="sdedit-strength" className="flex justify-between text-xs text-slate-300 mb-1 tabular-nums">
                  <span>Diffusions-Rauschstärke (t_start)</span>
                  <span className="font-mono text-emerald-300">{strength.toFixed(2)}</span>
                </label>
                <input
                  id="sdedit-strength"
                  type="range"
                  min={0.25}
                  max={0.95}
                  step={0.05}
                  value={strength}
                  onChange={(e) => setStrength(Number(e.target.value))}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* Solver & Hyperparameters */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
              <Sliders className="w-3.5 h-3.5 text-sky-400" />
              ODE / SDE Diffusions-Solver
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="sampler-select" className="block text-xs text-slate-300 mb-1">
                  Sampler-Algorithmus
                </label>
                <select
                  id="sampler-select"
                  value={sampler}
                  onChange={(e) => setSampler(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <option value="heun">Heun 2. Ordnung (Sphärisch)</option>
                  <option value="ddim">Cosine DDIM (Deterministisch)</option>
                  <option value="ddpm">Ancestral DDPM (Stochastisch)</option>
                </select>
              </div>

              <div>
                <label htmlFor="seed-input" className="block text-xs text-slate-300 mb-1">
                  Gauß-Rausch-Seed
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="seed-input"
                    type="number"
                    value={seedInput}
                    onChange={(e) => setSeedInput(e.target.value)}
                    placeholder="Zufall"
                    className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-mono text-slate-100 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                  />
                  <button
                    type="button"
                    onClick={randomizeSeed}
                    aria-label="Zufälligen Seed würfeln"
                    title="Zufälligen Seed würfeln"
                    className="cursor-pointer inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-slate-200 hover:bg-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                  >
                    <Dices className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="steps-slider" className="flex justify-between text-xs text-slate-300 mb-1 tabular-nums">
                  <span>Denoising-Schritte</span>
                  <span className="font-mono text-emerald-300">{steps}</span>
                </label>
                <input
                  id="steps-slider"
                  type="range"
                  min={8}
                  max={48}
                  step={2}
                  value={steps}
                  onChange={(e) => setSteps(Number(e.target.value))}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
              </div>

              <div>
                <label htmlFor="cfg-slider" className="flex justify-between text-xs text-slate-300 mb-1 tabular-nums">
                  <span>CFG Guidance (w)</span>
                  <span className="font-mono text-emerald-300">{guidanceScale.toFixed(1)}</span>
                </label>
                <input
                  id="cfg-slider"
                  type="range"
                  min={1.0}
                  max={8.5}
                  step={0.5}
                  value={guidanceScale}
                  onChange={(e) => setGuidanceScale(Number(e.target.value))}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label htmlFor="sr-toggle" className="text-xs text-slate-200 cursor-pointer select-none">
                4× Neurales Super-Resolution Netz (<code className="text-emerald-300">DetailRefinerSR</code> 64→256)
              </label>
              <input
                id="sr-toggle"
                type="checkbox"
                checked={useSuperRes}
                onChange={(e) => setUseSuperRes(e.target.checked)}
                className="w-4 h-4 rounded accent-emerald-500 cursor-pointer"
              />
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isGenerating}
            className="cursor-pointer w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 disabled:cursor-not-allowed px-4 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            <Sparkles className="w-4 h-4" />
            {isGenerating
              ? liveStreamStep
                ? `Entrausche Tensor… Schritt ${liveStreamStep.step}/${liveStreamStep.total} (t=${liveStreamStep.t})`
                : "Berechne Reverse-Diffusion…"
              : mode === "img2img"
              ? "Skizze per Diffusion transformieren"
              : "Aus Gauß-Rauschen generieren"}
          </button>
        </form>

        {/* Right Output & Diffusion Inspection */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  100 % Echtes PyTorch PNG-Raster (kein SVG)
                </span>
                {result && (
                  <span className="text-xs font-mono text-slate-300 tabular-nums">
                    Seed {result.seed} · {result.steps} Schritte · {result.sampler.toUpperCase()} · {result.elapsed_ms} ms
                  </span>
                )}
              </div>

              {result && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFrameIdx(null);
                      setShowRaw64((v) => !v);
                    }}
                    className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                      showRaw64
                        ? "border-sky-400 bg-sky-500/20 text-sky-200"
                        : "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    {showRaw64 ? "64×64 Basis-Tensor aktiv" : "64×64 vs 256×256"}
                  </button>
                  <a
                    href={result.image_url}
                    download={`aetherdiff-seed-${result.seed}.png`}
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                  >
                    <Download className="w-3.5 h-3.5" />
                    PNG speichern
                  </a>
                </div>
              )}
            </div>

            {/* Viewport */}
            <div className="relative mx-auto max-w-[420px] aspect-square rounded-xl overflow-hidden border border-slate-700 bg-slate-950 flex items-center justify-center">
              {displayedImageUrl ? (
                <>
                  <img
                    src={displayedImageUrl}
                    alt={result?.prompt || "Generiertes Diffusionsbild"}
                    width={256}
                    height={256}
                    className={`w-full h-full object-cover ${showRaw64 || activeFrame ? "pixelated" : ""}`}
                  />
                  {/* Optional 16x16 Cross-Attention Heatmap Overlay */}
                  {activeAttnObj && !isGenerating && (
                    <div
                      aria-label={`Cross-Attention Heatmap für ${activeAttnObj.token}`}
                      className="absolute inset-0 grid pointer-events-none"
                      style={{
                        gridTemplateColumns: "repeat(16, minmax(0, 1fr))",
                        gridTemplateRows: "repeat(16, minmax(0, 1fr))",
                      }}
                    >
                      {activeAttnObj.grid_16x16.flatMap((row, rIdx) =>
                        row.map((val, cIdx) => (
                          <div
                            key={`${rIdx}-${cIdx}`}
                            style={{
                              backgroundColor: `rgba(16, 185, 129, ${(val * 0.72).toFixed(3)})`,
                              boxShadow: val > 0.75 ? "inset 0 0 0 1px rgba(255,255,255,0.28)" : "none",
                            }}
                          />
                        ))
                      )}
                    </div>
                  )}

                  {/* Status Badge inside frame */}
                  <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
                    <span className="rounded-md bg-slate-950/85 border border-slate-700/80 px-2.5 py-1 text-xs font-mono text-slate-200 tabular-nums">
                      {isGenerating && liveStreamStep
                        ? `Live Reverse-Diffusion: Schritt ${liveStreamStep.step}/${liveStreamStep.total} · t=${liveStreamStep.t}`
                        : activeFrame
                        ? `Schritt ${activeFrame.step} · t=${activeFrame.t} · SNR ${activeFrame.snr_db} dB (${
                            frameViewMode === "xt" ? "Zustand x_t" : "Schätzung x̂_0"
                          })`
                        : showRaw64
                        ? "Roher 64×64×3 AetherUNet-Ausgabetensor"
                        : "256×256×3 PNG (AetherUNet + DetailRefinerSR)"}
                    </span>
                  </div>
                </>
              ) : (
                <div className="text-center p-6 space-y-2">
                  <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-sm text-slate-300">Initialisiere Gauß-Rauschen x_T ~ N(0, I)…</p>
                </div>
              )}
            </div>

            {/* Matched Semantic Concepts */}
            {result?.matched_concepts?.length > 0 && (
              <div className="mt-4 flex items-center gap-1.5 flex-wrap">
                <span className="text-xs text-slate-300">Erkannte Token-Konzepte:</span>
                {result.matched_concepts.map((c) => (
                  <span
                    key={c}
                    className="rounded-md border border-slate-700 bg-slate-950 px-2 py-0.5 text-xs font-mono text-emerald-300"
                  >
                    {c}
                  </span>
                ))}
              </div>
            )}

            {/* Cross-Attention Token Selector */}
            {result?.attention_maps?.length > 0 && (
              <div className="mt-4 pt-4 border-t border-slate-800">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-emerald-400" />
                    Räumliche U-Net Cross-Attention (16×16) pro Prompt-Wort prüfen:
                  </span>
                  {selectedAttnToken && (
                    <button
                      type="button"
                      onClick={() => setSelectedAttnToken(null)}
                      className="cursor-pointer text-xs text-emerald-300 hover:underline"
                    >
                      Overlay ausblenden
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {result.attention_maps.map((item, idx) => {
                    const active = selectedAttnToken === item.token;
                    return (
                      <button
                        key={`${item.token}-${idx}`}
                        type="button"
                        onClick={() => setSelectedAttnToken(active ? null : item.token)}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                          active
                            ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                            : "border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800"
                        }`}
                      >
                        „{item.token}“
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Reverse Diffusion Trajectory Filmstrip */}
            {result?.trajectory?.length > 0 && (
              <div className="mt-4 pt-4 border-t border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <span className="text-xs font-semibold text-slate-200">
                    Echte Reverse-Diffusion-Trajektorie (t = 1.00 Gauß-Rauschen → t = 0.00 Bild):
                  </span>
                  <div className="flex items-center gap-1.5">
                    {selectedFrameIdx !== null && (
                      <button
                        type="button"
                        onClick={() => setSelectedFrameIdx(null)}
                        className="cursor-pointer rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-xs text-emerald-300 hover:bg-emerald-500/20"
                      >
                        Zurück zum 256×256 Endergebnis
                      </button>
                    )}
                    <div className="inline-flex rounded-md border border-slate-700 bg-slate-950 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setFrameViewMode("xt")}
                        className={`cursor-pointer px-2 py-0.5 rounded ${
                          frameViewMode === "xt" ? "bg-slate-700 text-white" : "text-slate-300"
                        }`}
                      >
                        x_t (Rauschzustand)
                      </button>
                      <button
                        type="button"
                        onClick={() => setFrameViewMode("x0")}
                        className={`cursor-pointer px-2 py-0.5 rounded ${
                          frameViewMode === "x0" ? "bg-slate-700 text-white" : "text-slate-300"
                        }`}
                      >
                        x̂_0 (U-Net Vorhersage)
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {result.trajectory.map((frame, idx) => {
                    const isSelected = selectedFrameIdx === idx;
                    return (
                      <button
                        key={frame.step}
                        type="button"
                        onClick={() => setSelectedFrameIdx(isSelected ? null : idx)}
                        className={`cursor-pointer group rounded-lg border p-1 bg-slate-950 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                          isSelected
                            ? "border-emerald-400 ring-1 ring-emerald-400"
                            : "border-slate-800 hover:border-slate-600"
                        }`}
                      >
                        <img
                          src={frameViewMode === "xt" ? frame.xt_url : frame.x0_url}
                          alt={`Diffusionsschritt ${frame.step} bei t=${frame.t}`}
                          width={64}
                          height={64}
                          className="w-full aspect-square rounded object-cover pixelated"
                        />
                        <div className="mt-1 text-[11px] font-mono text-slate-300 tabular-nums leading-tight">
                          <div>S{frame.step}</div>
                          <div className="text-slate-400">t={frame.t}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Saved Gallery */}
      {gallery.length > 0 && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2 mb-4">
            <Clock className="w-4 h-4 text-emerald-400" />
            Zuletzt im Studio generierte Diffusionsbilder ({gallery.length})
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {gallery.map((item) => (
              <div
                key={item.id}
                className="group relative rounded-xl border border-slate-800 bg-slate-950 overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => {
                    setPrompt(item.prompt);
                    setSeedInput(String(item.seed));
                    setSampler(item.sampler);
                    setSteps(item.steps);
                  }}
                  className="cursor-pointer text-left flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <img
                    src={item.image_url}
                    alt={item.prompt}
                    width={192}
                    height={192}
                    loading="lazy"
                    className="w-full aspect-square object-cover"
                  />
                  <div className="p-2">
                    <p className="text-xs text-slate-200 line-clamp-2 leading-snug">{item.prompt}</p>
                    <p className="mt-1 text-[11px] font-mono text-slate-400 tabular-nums">
                      Seed {item.seed} · {item.sampler.toUpperCase()}
                    </p>
                  </div>
                </button>

                {confirmDeleteId === item.id ? (
                  <div className="absolute inset-x-1 top-1 rounded-lg bg-slate-950/95 border border-rose-500/60 p-1.5 flex items-center justify-between gap-1 z-10">
                    <span className="text-[11px] text-rose-200 pl-1">Löschen?</span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => handleDeleteGallery(item.id)}
                        className="cursor-pointer rounded bg-rose-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-rose-500"
                      >
                        Ja
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="cursor-pointer rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-200 hover:bg-slate-700"
                      >
                        Nein
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    aria-label="Generiertes Bild aus Verlauf entfernen"
                    onClick={() => setConfirmDeleteId(item.id)}
                    className="cursor-pointer absolute top-1.5 right-1.5 rounded-lg bg-slate-950/80 border border-slate-700 p-1.5 text-slate-300 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-rose-300 transition-opacity"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
