import React, { useEffect, useRef, useState } from "react";
import { Eraser, Paintbrush, Upload } from "lucide-react";

const PALETTE = [
  { hex: "#0f172a", name: "Nachtblau" },
  { hex: "#1d4ed8", name: "Ozeanblau" },
  { hex: "#06b6d4", name: "Türkis" },
  { hex: "#10b981", name: "Smaragd" },
  { hex: "#f59e0b", name: "Sonnengold" },
  { hex: "#ea580c", name: "Abendrot" },
  { hex: "#e11d48", name: "Lava-Rot" },
  { hex: "#9333ea", name: "Kosmos-Violett" },
  { hex: "#f8fafc", name: "Schneeweiß" },
];

export default function SketchCanvas({ onChangeDataUrl }) {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const [brushColor, setBrushColor] = useState("#ea580c");
  const [brushSize, setBrushSize] = useState(26);

  const emitCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas && onChangeDataUrl) {
      onChangeDataUrl(canvas.toDataURL("image/png"));
    }
  };

  const resetSkyBase = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, "#1e1b4b");
    grad.addColorStop(0.55, "#ea580c");
    grad.addColorStop(0.56, "#0f172a");
    grad.addColorStop(1, "#0284c7");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle mountain triangle hint
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.moveTo(25, 145);
    ctx.lineTo(105, 72);
    ctx.lineTo(185, 145);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#fde047";
    ctx.beginPath();
    ctx.arc(190, 68, 22, 0, Math.PI * 2);
    ctx.fill();
    emitCanvas();
  };

  useEffect(() => {
    resetSkyBase();
  }, []);

  const getCoords = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const paintAt = (e) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const { x, y } = getCoords(e);
    ctx.fillStyle = brushColor;
    ctx.beginPath();
    ctx.arc(x, y, brushSize / 2, 0, Math.PI * 2);
    ctx.fill();
  };

  const handleUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        emitCanvas();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/90 p-3 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
          <Paintbrush className="w-3.5 h-3.5 text-emerald-400" />
          SDEdit Startbild-Skizze (wird verrauscht & per U-Net entrauscht)
        </span>
        <div className="flex items-center gap-2">
          <label
            htmlFor="sdedit-upload"
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            Bild laden
          </label>
          <input
            id="sdedit-upload"
            type="file"
            accept="image/*"
            onChange={handleUpload}
            className="sr-only"
          />
          <button
            type="button"
            onClick={resetSkyBase}
            className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <Eraser className="w-3.5 h-3.5" />
            Vorlage
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 items-center">
        <canvas
          ref={canvasRef}
          width={256}
          height={256}
          onMouseDown={(e) => {
            drawingRef.current = true;
            paintAt(e);
          }}
          onMouseMove={paintAt}
          onMouseUp={() => {
            drawingRef.current = false;
            emitCanvas();
          }}
          onMouseLeave={() => {
            if (drawingRef.current) {
              drawingRef.current = false;
              emitCanvas();
            }
          }}
          onTouchStart={(e) => {
            drawingRef.current = true;
            paintAt(e);
          }}
          onTouchMove={paintAt}
          onTouchEnd={() => {
            drawingRef.current = false;
            emitCanvas();
          }}
          className="w-44 h-44 rounded-lg border border-slate-700 cursor-crosshair touch-none shrink-0"
        />

        <div className="flex-1 w-full space-y-3">
          <div>
            <span className="block text-xs text-slate-300 mb-1.5">Farbpalette</span>
            <div className="flex flex-wrap gap-1.5">
              {PALETTE.map((swatch) => (
                <button
                  key={swatch.hex}
                  type="button"
                  aria-label={`Farbe ${swatch.name}`}
                  onClick={() => setBrushColor(swatch.hex)}
                  style={{ backgroundColor: swatch.hex }}
                  className={`w-7 h-7 rounded-md cursor-pointer border transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    brushColor === swatch.hex
                      ? "border-white ring-2 ring-emerald-400"
                      : "border-slate-600 opacity-85 hover:opacity-100"
                  }`}
                />
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="brush-size-slider" className="block text-xs text-slate-300 mb-1 tabular-nums">
              Pinselgröße: {brushSize} px
            </label>
            <input
              id="brush-size-slider"
              type="range"
              min={8}
              max={56}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-full accent-emerald-500 cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
