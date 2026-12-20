import React, { useEffect, useState } from "react";
import {
  Activity,
  Play,
  Square,
  RotateCcw,
  Upload,
  Database,
  CheckCircle2,
} from "lucide-react";

function LossChart({ history }) {
  if (!history || history.length < 2) {
    return (
      <div className="h-44 rounded-xl border border-slate-800 bg-slate-950 flex items-center justify-center text-xs text-slate-300 px-4 text-center">
        Noch keine Live-Verlaufspunkte in dieser Sitzung – starte ein Weitertraining, um die Loss-Kurve in Echtzeit zu sehen.
      </div>
    );
  }

  const width = 560;
  const height = 160;
  const pad = 24;
  const vals = history.map((d) => d.v_mse);
  const minV = Math.min(...vals, 0);
  const maxV = Math.max(...vals, 0.05);
  const span = Math.max(maxV - minV, 1e-4);

  const points = history
    .map((d, i) => {
      const x = pad + (i / Math.max(history.length - 1, 1)) * (width - pad * 2);
      const y = height - pad - ((d.v_mse - minV) / span) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
      <div className="flex items-center justify-between text-xs text-slate-300 mb-1 tabular-nums">
        <span>Velocity-MSE Loss Verlauf ({history.length} Messpunkte)</span>
        <span className="font-mono text-emerald-300">
          Aktuell: {history[history.length - 1].v_mse.toFixed(4)}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-40 overflow-visible"
        role="img"
        aria-label="PyTorch Velocity MSE Trainingsverlust-Kurve"
      >
        <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="#334155" strokeWidth="1" />
        <line x1={pad} y1={pad} x2={pad} y2={height - pad} stroke="#334155" strokeWidth="1" />
        <polyline
          fill="none"
          stroke="#10b981"
          strokeWidth="2.4"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={points}
        />
      </svg>
    </div>
  );
}

export default function TrainingLab({ onStatusChange }) {
  const [status, setStatus] = useState(null);
  const [datasetPreview, setDatasetPreview] = useState([]);
  const [steps, setSteps] = useState(80);
  const [batchSize, setBatchSize] = useState(16);
  const [lr, setLr] = useState(0.0003);

  const [customCaption, setCustomCaption] = useState("");
  const [customFile, setCustomFile] = useState(null);
  const [uploadMsg, setUploadMsg] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);

  const refreshStatus = async () => {
    try {
      const r = await fetch("/api/train/status");
      if (r.ok) {
        const data = await r.json();
        setStatus(data);
        if (onStatusChange) onStatusChange(data);
      }
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    refreshStatus();
    fetch("/api/train/dataset-preview")
      .then((r) => (r.ok ? r.json() : { samples: [] }))
      .then((d) => setDatasetPreview(d.samples || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!status?.is_training) return;
    const timer = setInterval(refreshStatus, 1200);
    return () => clearInterval(timer);
  }, [status?.is_training]);

  const handleStart = async () => {
    const r = await fetch("/api/train/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ steps, batch_size: batchSize, lr }),
    });
    if (r.ok) {
      const data = await r.json();
      setStatus(data);
    }
  };

  const handleStop = async () => {
    const r = await fetch("/api/train/stop", { method: "POST" });
    if (r.ok) {
      const data = await r.json();
      setStatus(data);
    }
  };

  const handleResetBase = async () => {
    const r = await fetch("/api/train/reset-to-base", { method: "POST" });
    if (r.ok) {
      const data = await r.json();
      setStatus(data);
      if (onStatusChange) onStatusChange(data);
    }
    setConfirmReset(false);
  };

  const handleCustomUpload = async (e) => {
    e.preventDefault();
    if (!customFile || !customCaption.trim()) {
      setUploadMsg("Bitte Bilddatei und zugehörigen Prompt auswählen.");
      return;
    }
    const fd = new FormData();
    fd.append("file", customFile);
    fd.append("caption", customCaption.trim());
    setUploadMsg("Füge Trainingsbild hinzu…");
    const r = await fetch("/api/train/custom-sample", { method: "POST", body: fd });
    if (r.ok) {
      const data = await r.json();
      setUploadMsg(
        `Eigenes Trainingsbild „${data.caption}“ hinzugefügt (${data.custom_count} eigene Bilder aktiv). Starte jetzt das Live-Training!`
      );
      setCustomCaption("");
      setCustomFile(null);
      refreshStatus();
    } else {
      setUploadMsg("Upload fehlgeschlagen – bitte gültiges PNG/JPEG verwenden.");
    }
  };

  const progressPct =
    status?.is_training && status?.target_steps > 0
      ? Math.min(100, Math.round((status.run_steps_done / status.target_steps) * 100))
      : 0;

  const latestLoss = status?.loss_history?.[status.loss_history.length - 1];

  return (
    <div className="space-y-6">
      {/* Top Telemetry Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <span className="text-xs text-slate-300">Trainierte Optimizer-Steps</span>
          <p className="mt-1 text-2xl font-bold font-mono text-slate-50 tabular-nums">
            {status ? status.total_steps_trained.toLocaleString("de-DE") : "…"}
          </p>
          <span className="text-xs text-emerald-300">
            Quelle: {status?.checkpoint_source === "live_finetuned" ? "Live Fine-Tuned" : "Vortrainiertes Basis-Modell"}
          </span>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <span className="text-xs text-slate-300">Gesehene Trainingsbilder</span>
          <p className="mt-1 text-2xl font-bold font-mono text-slate-50 tabular-nums">
            {status ? status.total_samples_seen.toLocaleString("de-DE") : "…"}
          </p>
          <span className="text-xs text-slate-300">AdamW + EMA (0.992)</span>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <span className="text-xs text-slate-300">Letzter Velocity-Loss (v_MSE)</span>
          <p className="mt-1 text-2xl font-bold font-mono text-emerald-300 tabular-nums">
            {latestLoss ? latestLoss.v_mse.toFixed(4) : "—"}
          </p>
          <span className="text-xs text-slate-300 tabular-nums">
            SR-Edge-Loss: {latestLoss ? latestLoss.sr_loss.toFixed(4) : "—"}
          </span>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <span className="text-xs text-slate-300">Compute-Backend</span>
          <p className="mt-1 text-xl font-bold font-mono text-sky-300 uppercase">
            {status ? `${status.device} (${status.cpu_threads} Threads)` : "…"}
          </p>
          <span className="text-xs text-slate-300 tabular-nums">
            {latestLoss ? `${latestLoss.samples_per_sec} Bilder/s` : "PyTorch Autograd bereit"}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Controls & Custom Fine-Tuning */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              Echtes PyTorch Backpropagation-Training
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Führt echte Vorwärts-Verrauschung, U-Net-Geschwindigkeitsvorhersage,{" "}
              <code className="text-emerald-300">loss.backward()</code> und{" "}
              <code className="text-emerald-300">AdamW.step()</code> live im Container aus.
            </p>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="train-steps" className="block text-xs text-slate-300 mb-1">
                  Schritte
                </label>
                <select
                  id="train-steps"
                  value={steps}
                  onChange={(e) => setSteps(Number(e.target.value))}
                  disabled={status?.is_training}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 cursor-pointer"
                >
                  <option value={40}>40 Steps (~10s)</option>
                  <option value={80}>80 Steps (~20s)</option>
                  <option value={160}>160 Steps (~40s)</option>
                  <option value={320}>320 Steps (~80s)</option>
                </select>
              </div>

              <div>
                <label htmlFor="train-bs" className="block text-xs text-slate-300 mb-1">
                  Batch-Größe
                </label>
                <select
                  id="train-bs"
                  value={batchSize}
                  onChange={(e) => setBatchSize(Number(e.target.value))}
                  disabled={status?.is_training}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 cursor-pointer"
                >
                  <option value={8}>8</option>
                  <option value={16}>16</option>
                  <option value={24}>24</option>
                </select>
              </div>

              <div>
                <label htmlFor="train-lr" className="block text-xs text-slate-300 mb-1">
                  Lernrate
                </label>
                <select
                  id="train-lr"
                  value={lr}
                  onChange={(e) => setLr(Number(e.target.value))}
                  disabled={status?.is_training}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 cursor-pointer"
                >
                  <option value={0.0001}>1e-4 (Fein)</option>
                  <option value={0.0003}>3e-4 (Standard)</option>
                  <option value={0.0006}>6e-4 (Schnell)</option>
                </select>
              </div>
            </div>

            {status?.is_training && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-emerald-300 font-mono tabular-nums">
                  <span>Trainiere Schritt {status.run_steps_done} / {status.target_steps}…</span>
                  <span>{progressPct}%</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2.5 pt-1">
              {!status?.is_training ? (
                <button
                  type="button"
                  onClick={handleStart}
                  className="cursor-pointer flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
                >
                  <Play className="w-4 h-4" />
                  Live-Training starten
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStop}
                  className="cursor-pointer flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors"
                >
                  <Square className="w-4 h-4" />
                  Training anhalten
                </button>
              )}

              {confirmReset ? (
                <div className="flex items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-950/50 px-3 py-1.5">
                  <span className="text-xs text-rose-200">Auf Basis-Gewichte zurücksetzen?</span>
                  <button
                    type="button"
                    onClick={handleResetBase}
                    className="cursor-pointer rounded bg-rose-600 px-2 py-1 text-xs font-semibold text-white hover:bg-rose-500"
                  >
                    Ja
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="cursor-pointer rounded bg-slate-800 px-2 py-1 text-xs text-slate-200"
                  >
                    Abbruch
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  disabled={status?.is_training}
                  title="Basis-Checkpoint wiederherstellen"
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 px-3.5 py-2.5 text-xs font-medium text-slate-200 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Basis-Checkpoint
                </button>
              )}
            </div>
          </div>

          {/* Custom Image Fine-Tuning */}
          <form
            onSubmit={handleCustomUpload}
            className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-3.5"
          >
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Upload className="w-4 h-4 text-sky-400" />
              Eigenes Bild zum Fine-Tuning hinzufügen
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Lade ein beliebiges eigenes Bild mit Beschreibung hoch (lokal im Laufzeit-Datensatz gespeichert) und starte danach 40–80 Trainingsschritte, um das Diffusionsmodell darauf anzupassen.
            </p>
            <div>
              <label htmlFor="custom-train-file" className="block text-xs text-slate-300 mb-1">
                Trainingsbild (PNG / JPEG)
              </label>
              <input
                id="custom-train-file"
                type="file"
                accept="image/*"
                onChange={(e) => setCustomFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-200 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-xs file:font-medium file:text-slate-100 hover:file:bg-slate-700 cursor-pointer"
              />
            </div>
            <div>
              <label htmlFor="custom-train-caption" className="block text-xs text-slate-300 mb-1">
                Zugehöriger Text-Prompt
              </label>
              <input
                id="custom-train-caption"
                type="text"
                value={customCaption}
                onChange={(e) => setCustomCaption(e.target.value)}
                placeholder="z. B. Mein roter Leuchtturm am Meer bei Sonnenuntergang"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
              />
            </div>
            <button
              type="submit"
              className="cursor-pointer w-full rounded-xl border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 px-3.5 py-2.5 text-xs font-semibold text-sky-200 transition-colors"
            >
              Zum Trainings-Datensatz hinzufügen
            </button>
            {uploadMsg && (
              <p className="text-xs text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {uploadMsg}
              </p>
            )}
          </form>
        </div>

        {/* Loss Curve & Validation Sample */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-4">
            <h3 className="text-base font-semibold text-slate-100">
              Echtzeit-Konvergenz & Validierungs-Sample
            </h3>
            <LossChart history={status?.loss_history || []} />

            {status?.latest_val_preview && (
              <div className="flex flex-col sm:flex-row items-center gap-4 rounded-xl border border-slate-800 bg-slate-950 p-3">
                <img
                  src={status.latest_val_preview.image_url}
                  alt="Live-Validierungsbild während des Trainings"
                  width={112}
                  height={112}
                  className="w-28 h-28 rounded-lg object-cover border border-slate-700"
                />
                <div className="space-y-1">
                  <span className="text-xs font-semibold text-emerald-300">
                    Validierungs-Sample nach Step {status.latest_val_preview.step}
                  </span>
                  <p className="text-xs text-slate-200">
                    Prompt: „{status.latest_val_preview.prompt}“
                  </p>
                  <p className="text-xs text-slate-400">
                    Aus festem Gauß-Rausch-Seed 42 per Cosine-DDIM entrauscht.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Compositional Dataset Preview */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-400" />
              Auszug aus dem kompositionellen Trainings-Datensatz (x_0 Ground Truth)
            </h3>
            <p className="text-xs text-slate-300">
              Auf solchen kompositionellen Bild-Text-Paaren lernt das U-Net, wie Konzepte wie Himmel, Tageszeit, Berge, Wasser-Spiegelungen, Städte, Planeten und Farben zusammenhängen:
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {datasetPreview.map((s) => (
                <div key={s.id} className="rounded-xl border border-slate-800 bg-slate-950 overflow-hidden">
                  <img
                    src={s.image_url}
                    alt={s.caption_de}
                    width={128}
                    height={128}
                    loading="lazy"
                    className="w-full aspect-square object-cover"
                  />
                  <p className="p-2 text-[11px] text-slate-300 line-clamp-2 leading-snug">
                    {s.caption_de}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
