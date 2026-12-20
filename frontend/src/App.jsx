import React, { useEffect, useState } from "react";
import { Sparkles, Activity, Cpu } from "lucide-react";
import GeneratorStudio from "./components/GeneratorStudio";
import TrainingLab from "./components/TrainingLab";
import ArchitectureInspector from "./components/ArchitectureInspector";

const TABS = [
  { id: "studio", label: "Diffusions-Studio", icon: Sparkles },
  { id: "training", label: "Live-Training & Fine-Tuning", icon: Activity },
  { id: "architecture", label: "Modell-Architektur & Mathe", icon: Cpu },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("studio");
  const [health, setHealth] = useState(null);

  const loadHealth = async () => {
    try {
      const r = await fetch("/api/health");
      if (r.ok) {
        const d = await r.json();
        setHealth(d);
      }
    } catch {
      // ignore initial boot delay
    }
  };

  useEffect(() => {
    loadHealth();
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 flex flex-col">
      {/* Top Sticky Studio Header */}
      <header className="sticky top-0 z-20 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-sky-500 flex items-center justify-center text-slate-950 font-black text-base shrink-0 shadow-lg shadow-emerald-500/20">
              Æ
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-50">
                  AetherDiff-1
                </h1>
                <span className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-mono font-semibold text-emerald-300">
                  Eigenes PyTorch Diffusionsmodell
                </span>
              </div>
              <p className="text-xs text-slate-300 truncate">
                Von Grund auf selbst gebaut: Text-Transformer + Cosine v-Prediction U-Net + 4× Neural Super-Resolution
              </p>
            </div>
          </div>

          {/* Live Engine Telemetry Pills */}
          {health && (
            <div className="flex items-center gap-2 flex-wrap text-xs font-mono tabular-nums">
              <span className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-slate-200">
                {(health.parameters?.total / 1e6).toFixed(2)}M Params
              </span>
              <span className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-emerald-300">
                {health.total_steps_trained.toLocaleString("de-DE")} Train-Steps
              </span>
              <span className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-sky-300 uppercase">
                {health.device}
              </span>
            </div>
          )}
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex gap-1 overflow-x-auto border-t border-slate-900">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium border-b-2 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  active
                    ? "border-emerald-400 text-emerald-300 bg-emerald-500/5"
                    : "border-transparent text-slate-300 hover:text-white hover:bg-slate-900/60"
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === "studio" && <GeneratorStudio onGenerated={loadHealth} />}
        {activeTab === "training" && <TrainingLab onStatusChange={setHealth} />}
        {activeTab === "architecture" && <ArchitectureInspector />}
      </main>
    </div>
  );
}
