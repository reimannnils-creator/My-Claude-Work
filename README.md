# AetherDiff-1 — Eigenes KI-Diffusions-Bildmodell (From Scratch in PyTorch)

**AetherDiff-1** ist ein vollständig selbst entwickeltes, von Grund auf in **PyTorch** implementiertes generatives Text-zu-Bild- und Skizze-zu-Bild-Diffusionsmodell – ohne externe Bild-APIs, ohne fremde vortrainierte Gewichte und mit echter PNG-Rastersynthese aus reinem Gauß-Rauschen $\epsilon \sim \mathcal{N}(0, I)$.

## Architektur

1. **`AetherTokenizer` (`backend/diffusion/tokenizer.py`)**
   Zweisprachiger (Deutsch & Englisch) kompositioneller Tokenizer mit Komposita-Zerlegung (z. B. *„Bergsee“*, *„Sonnenuntergang“*, *„Palmenstrand“*, *„Sternenhimmel“*) und deterministischen Subwort-Buckets (`vocab_size=384`, `max_seq_len=24`).
2. **`TextTransformerEncoder` (`backend/diffusion/architecture.py`)**
   Selbst trainierter 2-Layer Multi-Head Self-Attention Transformer, der sowohl sequenzielle Token-Kontextvektoren für die räumliche Cross-Attention als auch einen globalen Pooling-Vektor für Adaptive Group Normalization (AdaGN) berechnet.
3. **`AetherUNet` (`backend/diffusion/architecture.py`)**
   Konditioniertes 64×64-RGB Diffusions-U-Net mit:
   - Kontinuierlichen Sinus-Fourier-Zeiteinbettungen ($\phi_t \in [0, \frac{\pi}{2}]$)
   - `PixelUnshuffle(2)` / `PixelShuffle(2)` + vollauflösender 64×64-Skip-Verbindung
   - `AdaGNResBlock` auf allen Auflösungsstufen (`32×32`, `16×16`, `8×8`)
   - 4-Head **Spatial-to-Text Cross-Attention** auf `16×16` und `8×8` (inkl. Live-Extraktion der Aufmerksamkeits-Heatmaps pro Prompt-Wort)
   - Globaler Multi-Head Self-Attention im `8×8`-Bottleneck
4. **`DetailRefinerSR` (`backend/diffusion/architecture.py`)**
   Trainiertes 4× Sub-Pixel Super-Resolution Residual-Netzwerk (`64×64 → 256×256 RGB`), konditioniert über AdaGN.
5. **Cosine $v$-Prediction Scheduler & Solver (`backend/diffusion/scheduler.py`)**
   Varianz-erhaltende trigonometrische Diffusion ($\alpha_t = \cos\phi_t, \sigma_t = \sin\phi_t$) mit:
   - **Heun 2nd-Order Spherical Predictor-Corrector ODE Solver**
   - **Deterministischem Cosine DDIM**
   - **Stochastischem Ancestral DDPM**
   - **Classifier-Free Guidance (CFG)** inkl. Negativ-Prompts und **SDEdit Skizze/Bild-zu-Bild**

## Training per CLI (CPU oder CUDA GPU)

```bash
python -m backend.train_cli --steps 1200 --batch-size 20 --lr 8e-4
```

## Vorschau-Konfiguration (`BASE44_PREVIEW_MODE`)

- In `frontend/vite.config.js` und `backend/main.py` erweitert die Umgebungsvariable `BASE44_PREVIEW_MODE === "1"` ausschließlich in der Sandbox die erlaubten Preview-Hosts (`.${BASE44_SANDBOX_HOST_DOMAIN}`) bzw. die Preview-CORS-Origin (`https://3000-${BASE44_PUBLIC_HOST_SUFFIX}`).
- Ist `BASE44_PREVIEW_MODE` nicht gesetzt oder ungleich `"1"`, gelten strikt die lokalen Standardeinstellungen (`localhost` / `127.0.0.1`).
