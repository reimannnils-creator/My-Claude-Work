import React, { useEffect, useState } from "react";
import { Cpu, RefreshCw, Sigma } from "lucide-react";

export default function ArchitectureInspector() {
  const [arch, setArch] = useState(null);
  const [forwardDemo, setForwardDemo] = useState(null);
  const [biomeSeed, setBiomeSeed] = useState(2026);

  useEffect(() => {
    fetch("/api/model/architecture")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setArch(d))
      .catch(() => {});
  }, []);

  const loadForwardDemo = async (seedVal) => {
    try {
      const r = await fetch("/api/forward-noise", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ biome_seed: seedVal }),
      });
      if (r.ok) {
        const d = await r.json();
        setForwardDemo(d);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadForwardDemo(biomeSeed);
  }, [biomeSeed]);

  if (!arch) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center text-sm text-slate-300">
        Lade PyTorch-Modell-Metadaten…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Architecture Summary */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
              <Cpu className="w-5 h-5 text-emerald-400" />
              {arch.name} — Echte PyTorch Modul- & Tensor-Inspektion
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">{arch.formulation}</p>
          </div>
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-right tabular-nums">
            <div className="text-xs text-emerald-300">Gesamt-Parameter (Trainierbar)</div>
            <div className="text-lg font-bold font-mono text-slate-50">
              {arch.parameters.total.toLocaleString("de-DE")}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5">
            <span className="text-slate-400">1. TextTransformerEncoder</span>
            <p className="mt-1 font-mono text-base font-semibold text-slate-100 tabular-nums">
              {arch.parameters.text_encoder.toLocaleString("de-DE")} Parameter
            </p>
            <p className="mt-1 text-slate-300">
              Vokabular {arch.vocab_size} Tokens · Sequenzlänge {arch.max_seq_len} · 2× Self-Attention Blöcke
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5">
            <span className="text-slate-400">2. AetherUNet (64×64 v-Prediction)</span>
            <p className="mt-1 font-mono text-base font-semibold text-emerald-300 tabular-nums">
              {arch.parameters.diffusion_unet.toLocaleString("de-DE")} Parameter
            </p>
            <p className="mt-1 text-slate-300">
              AdaGN Zeit/Text-Konditionierung + 4-Head Cross-Attention (16×16 & 8×8) + Self-Attention
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5">
            <span className="text-slate-400">3. DetailRefinerSR (4× Upscaler)</span>
            <p className="mt-1 font-mono text-base font-semibold text-sky-300 tabular-nums">
              {arch.parameters.super_resolution_net.toLocaleString("de-DE")} Parameter
            </p>
            <p className="mt-1 text-slate-300">
              Sub-Pixel PixelShuffle Faltungsnetzwerk (64×64 → 256×256 RGB)
            </p>
          </div>
        </div>

        {/* Live PyTorch Layer Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 text-slate-300 border-b border-slate-800">
              <tr>
                <th className="py-2.5 px-3 font-semibold">PyTorch Modul</th>
                <th className="py-2.5 px-3 font-semibold">Operation</th>
                <th className="py-2.5 px-3 font-semibold">Tensor-Form</th>
                <th className="py-2.5 px-3 font-semibold text-right">Parameter</th>
                <th className="py-2.5 px-3 font-semibold text-right">Gewichts-Std</th>
                <th className="py-2.5 px-3 font-semibold text-right">L2-Norm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 bg-slate-900/50 tabular-nums">
              {arch.layers.map((layer) => (
                <tr key={layer.name} className="hover:bg-slate-800/40">
                  <td className="py-2.5 px-3 font-mono text-emerald-300">{layer.name}</td>
                  <td className="py-2.5 px-3 text-slate-200">{layer.description}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-300">{layer.tensor_shape}</td>
                  <td className="py-2.5 px-3 font-mono text-right text-slate-100">
                    {layer.parameters.toLocaleString("de-DE")}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-right text-slate-300">
                    {layer.weight_std.toFixed(4)}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-right text-sky-300">
                    {layer.l2_norm.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive Forward Diffusion Process q(x_t | x_0) */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <Sigma className="w-4 h-4 text-sky-400" />
              Vorwärts-Diffusionsprozess q(x_t | x_0) = cos(φ_t)·x_0 + sin(φ_t)·ε
            </h3>
            <p className="text-xs text-slate-300">
              Live vom Backend berechnete Gauß-Verrauschung auf der Einheits-Hypersphäre (α_t² + σ_t² = 1):
            </p>
          </div>
          <button
            type="button"
            onClick={() => setBiomeSeed((s) => s + 37)}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-medium text-slate-200 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Andere Szene verrauschen
          </button>
        </div>

        {forwardDemo && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {forwardDemo.frames.map((f) => (
              <div key={f.t} className="rounded-xl border border-slate-800 bg-slate-950 p-2 space-y-1.5">
                <img
                  src={f.image_url}
                  alt={`Vorwärts-Diffusion bei t=${f.t}`}
                  width={160}
                  height={160}
                  className="w-full aspect-square rounded-lg object-cover pixelated"
                />
                <div className="text-[11px] font-mono text-slate-200 tabular-nums">
                  <div className="font-semibold text-emerald-300">t = {f.t.toFixed(1)}</div>
                  <div className="text-slate-400">α={f.alpha} · σ={f.sigma}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Mathematical Formulation */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 text-xs">
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-1.5">
            <div className="font-semibold text-emerald-300">v-Prediction & Orthogonale Rekonstruktion</div>
            <p className="font-mono text-slate-200">v_t = α_t · ε − σ_t · x_0</p>
            <p className="font-mono text-slate-200">x̂_0 = α_t · x_t − σ_t · v_θ(x_t, φ_t, c)</p>
            <p className="text-slate-300 leading-relaxed pt-1">
              Da [α_t, σ_t; −σ_t, α_t] eine exakte orthogonale Rotationsmatrix ist, bleibt das Signal-zu-Gradienten-Verhältnis sowohl bei t → 0 als auch bei t → 1 numerisch exakt stabil.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-1.5">
            <div className="font-semibold text-sky-300">Classifier-Free Guidance & Heun-Solver</div>
            <p className="font-mono text-slate-200">v_cfg = v_θ(x_t, ∅) + w · (v_θ(x_t, c) − v_θ(x_t, ∅))</p>
            <p className="font-mono text-slate-200">x_s = cos(Δφ) · x_t − sin(Δφ) · ½(v_t + v_s)</p>
            <p className="text-slate-300 leading-relaxed pt-1">
              Der sphärische Heun Predictor-Corrector integriert die Reverse-ODE zweiter Ordnung direkt im Winkelraum φ_t und erzeugt bereits in 16–24 Schritten scharfe RGB-Bilder.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
