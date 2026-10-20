"""Tests für den Vokoder (stimme.tts.vocoder / losses / train_vocoder). Schnell, deterministisch, ohne Netz."""
from __future__ import annotations

import json
import time

import numpy as np
import pytest
import torch

from stimme.audio.features import tts_mel
from stimme.config import TTS, TTS_DATA
from stimme.tts import losses as L
from stimme.tts import train_vocoder as TV
from stimme.tts import vocoder as V

TINY = {"dim": 48, "num_layers": 2}


@pytest.fixture(autouse=True)
def _one_thread():
    old = torch.get_num_threads()
    torch.set_num_threads(1)
    yield
    torch.set_num_threads(old)


@pytest.fixture(scope="module")
def syn_data(tmp_path_factory):
    d = tmp_path_factory.mktemp("syn_tts")
    return TV.make_synthetic_data(d, n_utts=8, seconds=(1.5, 2.5), seed=3)


def _harmonic(n: int, f0: float = 140.0, seed: int = 0) -> torch.Tensor:
    t = torch.arange(n) / TTS.sr
    g = torch.Generator().manual_seed(seed)
    w = sum(torch.sin(2 * np.pi * f0 * k * t) / k for k in range(1, 30)) * 0.15
    return (w + 0.003 * torch.randn(n, generator=g)).float()


def _randomize(net: V.VocoderNet, std: float = 0.1, seed: int = 0) -> V.VocoderNet:
    g = torch.Generator().manual_seed(seed)
    with torch.no_grad():
        for m in net.modules():
            if isinstance(m, (torch.nn.Conv1d, torch.nn.Linear)):
                m.weight.copy_(torch.randn(m.weight.shape, generator=g) * std)
        net.head.bias[:net.n_bins].fill_(-4.0)
    return net


# --------------------------------------------------------------------------------------------------
def test_istft_length_and_roundtrip():
    n = 256 * 40
    wav = _harmonic(n)
    spec = torch.stft(wav[None], 1024, 256, 1024, torch.hann_window(1024), center=True, return_complex=True)
    assert spec.shape[-1] == n // 256 + 1 == tts_mel(wav).shape[0]
    net = V.build_vocoder(TINY)
    y = net.istft(spec)
    assert y.shape == (1, (spec.shape[-1] - 1) * 256) == (1, n)
    assert torch.allclose(y[0], wav, atol=2e-5)  # STFT -> iSTFT == Identität (Hann, 75 % Überlappung)


def test_model_shapes_and_finite():
    net = V.build_vocoder({"model": TINY})
    for T in (2, 9, 33):
        mel = torch.randn(3, T, 80) * 2 - 5
        with torch.autocast("cpu", dtype=torch.bfloat16):
            spec = net.spectrum(mel)
        assert spec.shape == (3, 513, T) and spec.dtype == torch.complex64
        assert net(mel).shape == (3, (T - 1) * 256)
    assert torch.isfinite(net(mel)).all()
    assert net.receptive_radius == 3 * (1 + TINY["num_layers"])
    assert V.build_vocoder(None).cfg["dim"] == V.DEFAULT_MODEL_CFG["dim"]


def test_phase_is_unit_magnitude_independent():
    """Betrag kommt nur aus dem Log-Betrags-Kanal; die (Re, Im)-Paare werden auf Länge 1 normiert."""
    net = V.build_vocoder(TINY)
    mel = torch.randn(1, 12, 80) * 2 - 5
    h = net.backbone(mel)
    o = net.head(h)
    mag = torch.exp(o[..., :513].clamp(max=net.mag_log_max))
    spec = net.spectrum(mel)[0].T  # [T, F]
    assert torch.allclose(spec.abs(), mag[0], rtol=1e-4, atol=1e-7)


def test_overfit_tiny_dataset():
    """Winziger Datensatz: der Rekonstruktionsverlust fällt deutlich in < 1 min."""
    torch.manual_seed(0)
    S = 24
    wav = torch.stack([_harmonic(S * 256, 120, 1), _harmonic(S * 256, 170, 2)])
    mel = tts_mel(wav)  # [2, S+1, 80]
    net = V.build_vocoder({"dim": 64, "num_layers": 2})
    opt = torch.optim.AdamW(net.parameters(), lr=3e-3)
    st = L.MultiResSTFTLoss((256, 512))
    t0 = time.time()
    first = last = None
    for i in range(90):
        with torch.autocast("cpu", dtype=torch.bfloat16):
            spec = net.spectrum(mel)
        y = net.istft(spec)
        loss = 15 * L.mel_l1(y, mel) + st(y, wav)["loss"]
        opt.zero_grad()
        loss.backward()
        opt.step()
        if i == 0:
            first = loss.item()
        last = loss.item()
    assert time.time() - t0 < 60
    assert last < 0.5 * first, (first, last)


def test_checkpoint_roundtrip(tmp_path):
    net = _randomize(V.build_vocoder(TINY))
    mel = torch.randn(40, 80) * 2 - 5
    p = tmp_path / "v.pt"
    V.save_checkpoint(p, net, {"stage": "mel", "step": 5})
    assert not (tmp_path / "v.pt.tmp").exists()
    ck = torch.load(p, weights_only=True)
    assert set(ck) >= {"config", "state_dict", "meta"} and ck["config"]["model"]["dim"] == 48
    v1 = V.Vocoder(net, precision="fp32")
    v2 = V.load_vocoder(p, precision="fp32")
    assert not v2.is_fallback and v2.meta["step"] == 5
    w1, w2 = v1.mel_to_wav(mel), v2.mel_to_wav(mel)
    assert w2.dtype == np.float32 and w2.shape == ((40 - 1) * 256,)
    assert np.array_equal(w1, w2)
    # fp16-Export (Release-Format): kleiner, Ausgabe nahezu gleich
    q = V.export_inference(p, tmp_path / "v16.pt", fp16=True)
    assert q.stat().st_size < 0.7 * p.stat().st_size
    w3 = V.load_vocoder(q, precision="fp32").mel_to_wav(mel)
    assert np.abs(w3 - w1).max() <= 0.03 * (np.abs(w1).max() + 1e-6) + 1e-4


@pytest.mark.parametrize("phase", ["if", "direct"])
def test_chunking_consistency(phase):
    net = _randomize(V.build_vocoder({"dim": 48, "num_layers": 3, "phase": phase}))
    mel = torch.randn(333, 80) * 2 - 5
    full = V.Vocoder(net, precision="fp32", chunk_frames=10_000).mel_to_wav(mel)
    for chunk in (40, 64, 100):
        ch = V.Vocoder(net, precision="fp32", chunk_frames=chunk).mel_to_wav(mel)
        assert ch.shape == full.shape == (332 * 256,)
        assert np.abs(ch - full).max() <= 1e-4 * (np.abs(full).max() + 1e-6), (phase, chunk)
    # bf16: nur grobe Übereinstimmung der Energie (im Modus "if" integriert die Phase Rundungsrauschen -> absolute Phase driftet,
    # lokale Kohärenz nicht; ein Wellenform-Vergleich wäre dort nicht aussagekräftig)
    bf = V.Vocoder(net, precision="bf16", chunk_frames=64).mel_to_wav(mel)
    assert bf.shape == full.shape and np.isfinite(bf).all()
    assert abs(np.sqrt(np.mean(bf ** 2)) / np.sqrt(np.mean(full ** 2)) - 1) < 0.3


def test_if_phase_bin_center_sinusoid():
    """Phasenvorschub u=0 und Betrag nur in Bin k0 -> stationärer Sinus exakt bei k0*sr/n_fft (prüft die cumsum-/Vorschub-Formel)."""
    net = V.build_vocoder({**TINY, "phase": "if"})
    assert net.phase_mode == "if"
    T, k0 = 60, 40
    lm = torch.full((1, T, 513), -30.0)
    lm[0, :, k0] = float(np.log(100.0))
    w = net.istft(net.compose(lm, torch.zeros(1, T, 513)))
    assert w.shape == (1, (T - 1) * 256)
    S = torch.stft(w, 1024, 256, 1024, net.window, center=True, return_complex=True).abs()[0]
    frac = (S[k0 - 1:k0 + 2, 5:-5] ** 2).sum() / (S[:, 5:-5] ** 2).sum()
    assert frac > 0.999
    blocks = [float(w[0, i:i + 1000].pow(2).mean().sqrt()) for i in range(1000, 13000, 2000)]
    assert max(blocks) - min(blocks) < 0.01 * max(blocks)  # konstante Amplitude: keine Phasensprünge


def test_phase_config():
    assert V.build_vocoder({"dim": 32, "num_layers": 1}).phase_mode == "direct"  # Standard
    assert V.build_vocoder({"model": {"dim": 32, "num_layers": 1}}).phase_mode == "direct"  # Checkpoint ohne Feld
    assert V.build_vocoder({"dim": 32, "num_layers": 1, "phase": "if"}).head.out_features == 2 * 513
    with pytest.raises(ValueError):
        V.build_vocoder({"phase": "x"})


def test_f0_conditioning_model_and_chunking():
    net = _randomize(V.build_vocoder({"dim": 48, "num_layers": 2, "f0_cond": True}))
    assert net.f0_cond and net.embed.in_channels == 83
    mel = torch.randn(1, 150, 80) * 2 - 5
    f0 = torch.full((1, 150), 120.0)
    f0[0, 40:60] = 0.0  # stimmlos
    w_f0, w_none = net(mel, f0), net(mel)
    assert w_f0.shape == w_none.shape == (1, 149 * 256) and not torch.allclose(w_f0, w_none)  # F0 wirkt
    f_nan = torch.full_like(f0, float("nan"))
    assert torch.allclose(net(mel, f_nan), w_none)  # NaN == unbekannt == kein F0
    feats = V.VocoderNet.f0_features(f0, mel)
    assert feats.shape == (1, 150, 3) and feats[0, 50, 1] == 0 and feats[0, 10, 1] == 1 and torch.all(feats[..., 2] == 1)
    voc = V.Vocoder(net, precision="fp32", chunk_frames=40)
    full = V.Vocoder(net, precision="fp32", chunk_frames=10_000)
    a, b = voc.mel_to_wav(mel[0], f0[0].numpy()), full.mel_to_wav(mel[0], f0[0].numpy())
    assert np.abs(a - b).max() <= 1e-4 * (np.abs(b).max() + 1e-6)
    with pytest.raises(ValueError):
        voc.mel_to_wav(mel[0], np.zeros(100, np.float32))
    # Modell ohne f0_cond ignoriert F0 stillschweigend
    plain = V.Vocoder(V.build_vocoder(TINY), precision="fp32")
    assert np.array_equal(plain.mel_to_wav(mel[0], f0[0].numpy()), plain.mel_to_wav(mel[0]))


def test_augment_f0():
    f0 = torch.full((64, 50), 130.0)
    f0[:, 20:30] = 0.0
    out = TV.augment_f0(f0, TV.DEFAULT_CFG["aug"], torch.Generator().manual_seed(0))
    nan_rows = torch.isnan(out).all(1)
    assert 0.05 < nan_rows.float().mean() < 0.6 and not torch.isnan(out[~nan_rows]).any()
    kept = out[~nan_rows]
    assert torch.all(kept[:, 20:30] == 0) and (kept[:, :20] / 130.0).log().abs().max() < 0.2


def test_mel_to_wav_input_validation():
    voc = V.Vocoder(V.build_vocoder(TINY))
    assert voc.mel_to_wav(np.zeros((1, 80), np.float32)).shape == (0,)
    assert voc.mel_to_wav(np.full((30, 80), -11.5, np.float32)).shape == (29 * 256,)
    with pytest.raises(ValueError):
        voc.mel_to_wav(np.zeros((10, 79), np.float32))


def test_fallback_griffin_lim(tmp_path):
    mel = tts_mel(_harmonic(256 * 20))
    with pytest.warns(RuntimeWarning, match="Griffin-Lim"):
        v = V.load_vocoder(tmp_path / "gibt_es_nicht.pt")
    assert v.is_fallback
    w = v.mel_to_wav(mel)
    assert w.dtype == np.float32 and w.shape == ((mel.shape[0] - 1) * 256,) and np.isfinite(w).all()
    with pytest.raises(FileNotFoundError):
        V.load_vocoder(tmp_path / "gibt_es_nicht.pt", allow_fallback=False)


# --------------------------------------------------------------------------------------------------
def test_losses_basic():
    wav = torch.stack([_harmonic(8192, 120, 1), _harmonic(8192, 150, 2)])
    st = L.MultiResSTFTLoss()
    same = st(wav, wav)
    assert float(same["sc"]) < 1e-4 and float(same["mag"]) < 1e-4
    other = st(wav, wav.flip(0))
    assert float(other["loss"]) > 0.1
    y = wav.clone().requires_grad_(True)
    assert float(L.mel_l1(y, tts_mel(wav)).detach()) < 1e-5
    L.mel_l1(y * 0.5, tts_mel(wav)).backward()
    assert y.grad is not None and torch.isfinite(y.grad).all()


@pytest.mark.parametrize("kind", ["hinge", "lsgan"])
def test_discriminator_and_gan_losses(kind):
    d = L.MultiResDiscriminator((256, 512), channels=8)
    real = torch.stack([_harmonic(8192, 120, 1), _harmonic(8192, 150, 2)])
    fake = (real + 0.05 * torch.randn_like(real)).requires_grad_(True)
    ro, rf = d(real)
    fo, ff = d(fake)
    assert len(ro) == 2 and all(o.dim() == 4 for o in ro)
    ld = L.d_loss(ro, fo, kind)
    lg = L.g_adv_loss(fo, kind) + L.feature_matching(rf, ff)
    (ld + lg).backward()
    assert torch.isfinite(ld) and torch.isfinite(lg) and fake.grad is not None
    assert all(p.grad is not None for p in d.parameters())


def test_augment_and_schedule():
    cfg = TV.DEFAULT_CFG["aug"]
    mel = torch.randn(4, 20, 80)
    a1 = TV.augment_mel(mel, cfg, torch.Generator().manual_seed(1))
    a2 = TV.augment_mel(mel, cfg, torch.Generator().manual_seed(1))
    assert a1.shape == mel.shape and torch.equal(a1, a2) and not torch.equal(a1, mel)
    assert (a1 - mel).abs().mean() < 0.5
    lrs = [TV.lr_at(1e-3, 1000, f, 100, 0.05) for f in np.linspace(0, 1, 11)]
    assert lrs[0] == pytest.approx(1e-3) and lrs[-1] == pytest.approx(5e-5) and all(np.diff(lrs) <= 1e-12)
    assert TV.lr_at(1e-3, 0, 0.0, 100, 0.05) < 2e-5  # Warmup


def test_segment_alignment(syn_data):
    """Eingabe-Mel-Frames ``k..k+S`` == Mel des Wellenform-Segments (Rand-Frames ausgenommen): exakte Ausrichtung."""
    data = TV.TTSData(syn_data)
    sp = TV.SegmentSampler(data, "train", 8192, seed=1)
    mel, wav, is_pred, f0 = sp.batch(6)
    assert mel.shape == (6, 33, 80) and wav.shape == (6, 8192) and not is_pred.any() and f0.shape == (6, 33)
    ref = tts_mel(wav)
    assert (mel[:, 2:-2] - ref[:, 2:-2]).abs().max() < 0.02  # nur float16-Rundung
    # um 1 Frame verschobene Wellenform würde deutlich abweichen -> Test hat Aussagekraft
    assert (mel[:, 2:-2, :] - tts_mel(torch.roll(wav, 256, 1))[:, 2:-2]).abs().mean() > 0.05
    fm, fw, ff = sp.fixed(2)
    assert fm.shape == (2, 33, 80) and fw.shape == (2, 8192) and ff.shape == (2, 33)


def test_mel_source_layout(syn_data, tmp_path):
    """--mel-source: gleiches Layout wie mel.f16; mit mix=1 werden ausschliesslich vorhergesagte Mels benutzt."""
    mel = np.fromfile(syn_data / "mel.f16", dtype=np.float16)
    ms = tmp_path / "pred"
    ms.mkdir()
    (mel + np.float16(1.0)).tofile(ms / "mel.f16")
    data = TV.TTSData(syn_data, ms)
    sp = TV.SegmentSampler(data, "train", 8192, seed=1)
    m_pred, w, ip, _ = sp.batch(4, pred_mix=1.0)
    assert ip.all()
    # vorhergesagtes Mel = echtes Mel + 1 (hier konstruiert) -> Differenz zum Mel der Wellenform ~ 1
    assert (m_pred[:, 2:-2] - tts_mel(w)[:, 2:-2]).mean() == pytest.approx(1.0, abs=0.01)
    m_gt, _, ip0, _ = sp.batch(4, pred_mix=0.0)
    assert not ip0.any()


def test_train_resume_and_gan_stage(syn_data, tmp_path):
    small = ["model.dim=32", "model.num_layers=2", "train.batch_size=4", "train.segment_samples=8192", "val.n_segments=1",
             "val.segment_samples=8192", "log_seconds=100", "val.every_s=1000", "gan.d_channels=4", "gan.d_batch=2",
             'loss.stft_fft=[256,512]']
    run = tmp_path / "run"
    base = ["--run-dir", str(run), "--data", str(syn_data), "--threads", "1", "--set", *small]
    r1 = TV.train(TV.parse_args(["--max-hours", "0.0012", *base]))
    assert r1["step"] > 3 and (run / "ckpt_last.pt").is_file() and (run / "ckpt_best.pt").is_file()
    assert not list(run.glob("*.tmp"))
    ck = torch.load(run / "ckpt_last.pt", weights_only=True)
    assert ck["train_state"]["step"] == r1["step"] and ck["meta"]["stage"] == "mel"
    r2 = TV.train(TV.parse_args(["--max-hours", "0.0024", "--resume", *base]))
    assert r2["step"] > r1["step"] and r2["elapsed"] > r1["elapsed"]
    lines = [json.loads(x) for x in (run / "metrics.jsonl").read_text().splitlines()]
    assert any(x.get("final") for x in lines)
    # Inferenz aus dem Trainings-Checkpoint (EMA-Gewichte)
    v = V.load_vocoder(run / "ckpt_best.pt")
    assert v.mel_to_wav(torch.randn(20, 80) - 5).shape == (19 * 256,)
    # GAN-Stufe ab --init
    gan = tmp_path / "gan"
    r3 = TV.train(TV.parse_args(["--run-dir", str(gan), "--data", str(syn_data), "--threads", "1", "--max-hours", "0.0015",
                                 "--stage", "gan", "--init", str(run / "ckpt_best.pt"), "--set", *small]))
    assert r3["step"] > 1
    ckg = torch.load(gan / "ckpt_last.pt", weights_only=True)
    assert "disc" in ckg["train_state"] and ckg["meta"]["stage"] == "gan"
    with pytest.raises(SystemExit):  # Stufe passt nicht zum Resume-Checkpoint
        TV.train(TV.parse_args(["--run-dir", str(gan), "--data", str(syn_data), "--threads", "1", "--max-hours", "0.001",
                                "--stage", "mel", "--resume", "--set", *small]))


def test_train_with_f0_cond(syn_data, tmp_path):
    small = ["model.dim=32", "model.num_layers=2", "model.f0_cond=true", "train.batch_size=4", "train.segment_samples=8192",
             "val.n_segments=1", "val.segment_samples=8192", "log_seconds=100", "val.every_s=1000"]
    r = TV.train(TV.parse_args(["--run-dir", str(tmp_path / "f"), "--data", str(syn_data), "--threads", "1", "--max-hours", "0.001",
                                "--set", *small]))
    assert r["step"] > 2
    v = V.load_vocoder(tmp_path / "f" / "ckpt_best.pt")
    assert v.net.f0_cond and v.mel_to_wav(torch.randn(20, 80) - 5, np.full(20, 120.0)).shape == (19 * 256,)


def test_bench_mode_runs():
    r = TV.train(TV.parse_args(["--bench-steps", "2", "--threads", "1", "--set", "model.dim=32", "model.num_layers=2",
                                "train.batch_size=2", "train.segment_samples=4096"]))
    assert r["step_median_s"] > 0 and r["stage"] == "mel"


@pytest.mark.skipif(not (TTS_DATA / "manifest.jsonl").is_file() or not (TTS_DATA / "mel.f16").is_file(),
                    reason="echte TTS-Daten nicht vorhanden")
def test_real_data_alignment():
    data = TV.TTSData(TTS_DATA)
    sp = TV.SegmentSampler(data, "train", 16384, seed=5)
    mel, wav, _, _ = sp.batch(8)
    ref = tts_mel(wav)
    diff = (mel[:, 2:-2] - ref[:, 2:-2]).abs()
    assert diff.median() < 0.05, float(diff.median())
    assert (mel[:, 2:-2] - tts_mel(torch.roll(wav, 256, 1))[:, 2:-2]).abs().mean() > diff.mean() * 2


# --------------------------------------------------------------------------------------------------
# Quelle-Filter-Vokoder (model.type = "sf")
# --------------------------------------------------------------------------------------------------
SF_TINY = {"type": "sf", "dim": 48, "num_layers": 2}


def _peak_hz(x: torch.Tensor) -> float:
    w = x * torch.hann_window(len(x))
    s = torch.fft.rfft(w, n=len(x) * 4).abs()
    return float(torch.fft.rfftfreq(len(x) * 4, 1 / TTS.sr)[s.argmax()])


def test_sf_excitation_length_and_periodicity():
    T = 60
    f0 = torch.full((1, T), 150.0)
    e = V.harmonic_excitation(f0)
    assert e.shape == (1, (T - 1) * 256) and torch.isfinite(e).all()
    seg = e[0, 2000:2000 + 8192]
    # Periodizität: Autokorrelation hat ihr Maximum bei der Periode 22050/150 = 147 Samples
    ac = torch.fft.irfft(torch.fft.rfft(seg, n=2 * len(seg)).abs() ** 2)[:400]
    assert abs(int(ac[100:200].argmax()) + 100 - 147) <= 1
    # Grundton im Spektrum bei f0 (stärkste Linie der gewichteten Harmonischen liegt ein Vielfaches davon), Linien exakt bei k*f0
    s = torch.fft.rfft(seg * torch.hann_window(len(seg)), n=len(seg) * 4).abs()
    fr = torch.fft.rfftfreq(len(seg) * 4, 1 / TTS.sr)
    for k in (1, 2, 5, 20):
        band = (fr > k * 150 - 20) & (fr < k * 150 + 20)
        assert abs(float(fr[band][s[band].argmax()]) - k * 150) < 1.5
    # zwischen den Harmonischen (k+0,5) deutlich weniger Energie
    mid = (fr > 7.5 * 150 - 10) & (fr < 7.5 * 150 + 10)
    assert s[mid].max() < 0.05 * s.max()
    # oberhalb fmax (10 kHz) nichts
    assert s[fr > 10500].max() < 1e-3 * s.max()


def test_sf_excitation_follows_f0_glide_and_unvoiced_is_silent():
    T = 80
    f0 = torch.zeros(1, T)
    f0[0, 20:60] = torch.linspace(100, 200, 40)  # stimmhaft 20..59, Rest stimmlos
    e = V.harmonic_excitation(f0)[0]
    assert float(e[:19 * 256].abs().max()) == 0.0 and float(e[61 * 256:].abs().max()) == 0.0  # stimmlos -> keine Harmonische
    assert float(e[22 * 256:58 * 256].abs().max()) > 1.0
    # Grundton allein (kmax=1): momentane Frequenz (Hilbert) folgt dem linearen F0-Verlauf
    from scipy.signal import hilbert

    e1 = V.harmonic_excitation(f0, kmax=1)[0].numpy().astype(np.float64)
    inst = np.diff(np.unwrap(np.angle(hilbert(e1)))) * TTS.sr / (2 * np.pi)
    for fr in (25, 40, 55):
        want = 100 + 100 * (fr - 20) / 39
        assert abs(inst[fr * 256 - 50:fr * 256 + 50].mean() - want) < 1.0, fr


def test_sf_unvoiced_frames_are_noise_only():
    net = V.build_vocoder(SF_TINY)
    f0 = torch.zeros(1, 30)
    f0[0, 10:20] = 130.0
    e_h, e_n = net.excitation(f0, torch.Generator().manual_seed(0))
    assert e_h.shape == e_n.shape == (1, 513, 30)
    assert float(e_h[0, :, :6].abs().max()) < 1e-6 and float(e_h[0, :, 24:].abs().max()) < 1e-6  # Stimmlos: nur Rauschen
    assert float(e_n[0].abs().mean()) > 0.3
    assert float(e_h[0, :, 12:18].abs().max()) > 0.5
    # reproduzierbares Rauschen
    e2 = net.excitation(f0, torch.Generator().manual_seed(0))[1]
    assert torch.equal(e_n, e2)


def test_sf_fill_f0_bridges_and_holds():
    f0 = torch.tensor([[0, 0, 100, 0, 0, 200, 0, 0.0]])
    out, v = V.fill_f0(f0)
    assert torch.allclose(out[0], torch.tensor([100, 100, 100, 133.3333, 166.6667, 200, 200, 200.0]), atol=1e-3)
    assert v.tolist() == [[0, 0, 1, 0, 0, 1, 0, 0]]
    out0, v0 = V.fill_f0(torch.zeros(1, 5))
    assert torch.isfinite(out0).all() and float(v0.sum()) == 0


def test_sf_model_shapes_finite_and_needs_f0():
    net = V.build_vocoder(SF_TINY)
    assert net.cfg["type"] == "sf" and net.needs_f0 and V.build_vocoder({"dim": 48, "num_layers": 2}).cfg["type"] == "convnext"
    mel = torch.randn(2, 20, 80) * 2 - 6
    f0 = torch.full((2, 20), 120.0)
    f0[1, :5] = 0.0
    with torch.autocast("cpu", dtype=torch.bfloat16):
        spec = net.spectrum(mel, f0)
    assert spec.shape == (2, 513, 20) and spec.dtype == torch.complex64
    y = net(mel, f0)
    assert y.shape == (2, 19 * 256) and torch.isfinite(y).all()
    with pytest.raises(ValueError, match="f0"):
        net.frame_params(mel, None)
    # NaN im F0 gilt als stimmlos
    f0n = f0.clone()
    f0n[0, 3] = float("nan")
    assert torch.isfinite(net(mel, f0n)).all()


def test_sf_unity_filter_reproduces_excitation_structure():
    """Mit Gain-Start (g aus dem Mel) und Phase 0 enthält die Ausgabe in stimmhaften Frames die Harmonischen bei k*f0."""
    net = V.build_vocoder(SF_TINY)
    n = 256 * 40
    f0v = 140.0
    wav = _harmonic(n, f0v)
    mel = tts_mel(wav)[None]
    f0 = torch.full((1, mel.shape[1]), f0v)
    with torch.no_grad():
        net.head.weight.zero_()
        y = net(mel, f0)[0]
    seg = y[2048:2048 + 4096]
    s = torch.fft.rfft(seg * torch.hann_window(len(seg)), n=len(seg) * 4).abs()
    fr = torch.fft.rfftfreq(len(seg) * 4, 1 / TTS.sr)
    band = (fr > 2 * f0v - 30) & (fr < 2 * f0v + 30)
    assert abs(float(fr[band][s[band].argmax()]) - 2 * f0v) < 3


def test_sf_vocoder_wrapper_needs_f0_chunking_and_checkpoint(tmp_path):
    net = _randomize(V.build_vocoder({"type": "sf", "dim": 48, "num_layers": 3}))
    mel = torch.randn(333, 80) * 2 - 6
    f0 = torch.where(torch.rand(333) < 0.7, 100 + 50 * torch.rand(333), torch.zeros(333))
    v = V.Vocoder(net, precision="fp32", chunk_frames=10_000)
    assert v.needs_f0
    with pytest.raises(ValueError, match="f0"):
        v.mel_to_wav(mel)
    full = v.mel_to_wav(mel, f0)
    assert full.shape == (332 * 256,) and full.dtype == np.float32 and np.isfinite(full).all()
    for chunk in (40, 64):
        ch = V.Vocoder(net, precision="fp32", chunk_frames=chunk).mel_to_wav(mel, f0)
        assert np.abs(ch - full).max() <= 1e-3 * (np.abs(full).max() + 1e-6) + 1e-5, chunk
    # Checkpoint-Rundlauf; Variante 'sf' wählt models/tts/vocoder_sf.pt
    p = tmp_path / "vocoder_sf.pt"
    V.save_checkpoint(p, net, {"stage": "mel", "step": 3})
    v2 = V.load_vocoder(p, precision="fp32", chunk_frames=10_000)
    assert v2.needs_f0 and np.array_equal(v2.mel_to_wav(mel, f0), full)
    q = V.export_inference(p, tmp_path / "e.pt", fp16=True)
    assert V.load_vocoder(q, precision="fp32").needs_f0
    with pytest.raises(FileNotFoundError):
        V.load_vocoder(None, variant="sf", allow_fallback=False) if not V.SF_PATH.is_file() else (_ for _ in ()).throw(FileNotFoundError())
    with pytest.raises(ValueError):
        V.load_vocoder(variant="xyz")


def test_sf_warm_start_and_f0_augmentation(tmp_path):
    old = _randomize(V.build_vocoder(TINY))
    p = tmp_path / "old.pt"
    V.save_checkpoint(p, old, {})
    net = V.build_vocoder(SF_TINY)
    info = V.warm_start_backbone(net, p)
    assert "head.weight" in info["übersprungen"] and any(k.startswith("blocks.0.") for k in info["geladen"])
    assert torch.equal(net.blocks[1].pw1.weight, old.blocks[1].pw1.weight)
    assert torch.equal(net.embed.weight[:, :80], old.embed.weight) and float(net.embed.weight[:, 80:].detach().abs().sum()) == 0
    cfg = TV.DEFAULT_CFG["aug"]
    f0 = torch.zeros(64, 100)
    f0[:, 20:80] = 120.0
    g = torch.Generator().manual_seed(0)
    a = TV.augment_f0_sf(f0, cfg, g)
    assert a.shape == f0.shape and torch.isfinite(a).all()
    ok = a[(a > 0) & (f0 > 0)]
    assert float((ok / 120.0 - 1).abs().max()) <= 0.0101  # glatte Verschiebung <= 1 %
    assert float((a != f0).float().mean()) > 0.0  # es wird etwas verändert (Verschiebung / Voicing-Fehler)
    assert float(((a == 0) & (f0 > 0)).float().sum()) > 0 and float(((a > 0) & (f0 == 0)).float().sum()) > 0  # beide Fehlerarten kommen vor


def test_sf_training_smoke(syn_data, tmp_path):
    """Training Stufe mel mit sf-Modell: Verlust endlich, Checkpoint -> Inferenz mit F0, Resume."""
    run = tmp_path / "sf"
    cfg = tmp_path / "c.json"
    cfg.write_text(json.dumps({"model": SF_TINY, "train": {"batch_size": 2, "segment_samples": 4096},
                               "loss": {"stft_on_pred": False}, "val": {"n_segments": 2, "segment_samples": 4096, "every_s": 1},
                               "optim": {"warmup_steps": 2}, "ckpt_minutes": 0.01, "log_seconds": 1}))
    args = TV.parse_args(["--run-dir", str(run), "--threads", "1", "--max-hours", "0.004", "--config", str(cfg),
                          "--data", str(syn_data), "--stage", "mel"])
    res = TV.train(args)
    assert res["step"] >= 2 and np.isfinite(res["val"]["val_mel_l1"])
    v = V.load_vocoder(run / "ckpt_best.pt", precision="fp32")
    assert v.needs_f0
    wav = v.mel_to_wav(torch.randn(30, 80) - 6, np.full(30, 130.0))
    assert wav.shape == (29 * 256,) and np.isfinite(wav).all()
    args2 = TV.parse_args(["--run-dir", str(run), "--threads", "1", "--max-hours", "0.006", "--config", str(cfg),
                           "--data", str(syn_data), "--stage", "mel", "--resume"])
    assert TV.train(args2)["step"] > res["step"]


def test_sf_noise_flat_and_jitter_options():
    f0 = torch.full((1, 40), 140.0)
    a = V.build_vocoder({**SF_TINY, "noise_flat": True, "harm_jitter": 0.01})
    e_h, e_n = a.excitation(f0, torch.Generator().manual_seed(3))
    e_h2, e_n2 = a.excitation(f0, torch.Generator().manual_seed(3))
    assert torch.equal(e_h, e_h2) and torch.equal(e_n, e_n2)  # reproduzierbar
    # flaches Rauschen: Betrag je Bin (ohne Fensterrand-Effekte) nahezu konstant, deutlich weniger Streuung als weisses Rauschen
    b = V.build_vocoder(SF_TINY)
    _, w_n = b.excitation(f0, torch.Generator().manual_seed(3))
    assert float(e_n.abs()[0, :, 4:-4].std()) < 0.8 * float(w_n.abs()[0, :, 4:-4].std())
    # Jitter verbreitert die Linien: Energie zwischen den Harmonischen steigt, Grundton bleibt
    e0 = V.harmonic_excitation(f0)[0, 2048:2048 + 8192]
    ej = V.harmonic_excitation(f0, jitter=0.01, generator=torch.Generator().manual_seed(0))[0, 2048:2048 + 8192]
    fr = torch.fft.rfftfreq(len(e0) * 4, 1 / TTS.sr)

    def mid_ratio(x):
        s = torch.fft.rfft(x * torch.hann_window(len(x)), n=len(x) * 4).abs()
        sel = (fr > 3000) & (fr < 4000)
        return float(s[sel].min() / s[sel].max())

    assert mid_ratio(ej) > 3 * mid_ratio(e0)
    assert abs(_peak_hz(ej[:4096]) - 140) < 6
