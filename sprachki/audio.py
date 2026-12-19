"""Mel-Spektrogramm, exakt kompatibel zum Vocos-Vocoder (24 kHz, 100 Mel, hop 256)."""
import numpy as np

SR = 24000
N_FFT = 1024
HOP = 256
N_MELS = 100


def mel_filterbank():
    """HTK-Mel-Filterbank wie torchaudio.MelSpectrogram (norm=None), Form (513, 100)."""
    def hz2mel(f):
        return 2595.0 * np.log10(1.0 + f / 700.0)

    def mel2hz(m):
        return 700.0 * (10.0 ** (m / 2595.0) - 1.0)

    freqs = np.linspace(0, SR // 2, N_FFT // 2 + 1)
    m_pts = np.linspace(hz2mel(0.0), hz2mel(SR / 2.0), N_MELS + 2)
    f_pts = mel2hz(m_pts)
    f_diff = f_pts[1:] - f_pts[:-1]
    slopes = f_pts[None, :] - freqs[:, None]
    down = -slopes[:, :-2] / f_diff[:-1]
    up = slopes[:, 2:] / f_diff[1:]
    return np.maximum(0.0, np.minimum(down, up)).astype(np.float32)


_FB = None
_WIN = None


def _consts():
    global _FB, _WIN
    if _FB is None:
        _FB = mel_filterbank()
        _WIN = (0.5 - 0.5 * np.cos(2 * np.pi * np.arange(N_FFT) / N_FFT)).astype(np.float32)  # hann, periodisch
    return _FB, _WIN


def log_mel(wav):
    """wav: float32 (T,) in [-1,1] @24 kHz -> log-Mel (100, frames). Reines NumPy."""
    fb, win = _consts()
    wav = np.asarray(wav, dtype=np.float32)
    x = np.pad(wav, (N_FFT // 2, N_FFT // 2), mode="reflect")
    n = 1 + (len(x) - N_FFT) // HOP
    idx = np.arange(N_FFT)[None, :] + HOP * np.arange(n)[:, None]
    spec = np.abs(np.fft.rfft(x[idx] * win, axis=1)).astype(np.float32)  # (n, 513)
    mel = spec @ fb
    return np.log(np.maximum(mel, 1e-7)).T.astype(np.float32)


def istft(mag, cos, sin):
    """Inverse STFT (center=True, hann) aus Betrag und Phase. Eingaben (513, frames)."""
    _, win = _consts()
    spec = (mag * (cos + 1j * sin)).T  # (n, 513)
    frames = np.fft.irfft(spec, n=N_FFT, axis=1).astype(np.float32) * win
    n = frames.shape[0]
    out_len = N_FFT + HOP * (n - 1)
    y = np.zeros(out_len, dtype=np.float32)
    wsum = np.zeros(out_len, dtype=np.float32)
    w2 = win * win
    for k in range(N_FFT // HOP):  # überlappende Addition, vektorisiert je Versatz
        sel = frames[k::N_FFT // HOP]
        pos = (np.arange(k, n, N_FFT // HOP) * HOP)[:, None] + np.arange(N_FFT)[None, :]
        y[pos.reshape(-1)] += sel.reshape(-1)
        wsum[pos.reshape(-1)] += np.tile(w2, sel.shape[0])
    y = y[N_FFT // 2: out_len - N_FFT // 2]
    wsum = wsum[N_FFT // 2: out_len - N_FFT // 2]
    return y / np.maximum(wsum, 1e-8)


def load_wav(path, sr=SR):
    """Lädt eine Audiodatei als Mono-float32 mit Ziel-Abtastrate (wav/flac/ogg/mp3; m4a u. a. über ffmpeg)."""
    import os
    if not os.path.isfile(path):
        raise FileNotFoundError("Audiodatei nicht gefunden: %s" % path)
    try:
        import soundfile as sf
        wav, in_sr = sf.read(path, dtype="float32", always_2d=True)
        wav = wav.mean(axis=1)
    except Exception:
        try:
            import wave
            with wave.open(path, "rb") as f:
                in_sr, ch, sw = f.getframerate(), f.getnchannels(), f.getsampwidth()
                raw = f.readframes(f.getnframes())
            if sw != 2:
                raise ValueError("nur 16-Bit-WAV")
            wav = np.frombuffer(raw, "<i2").astype(np.float32).reshape(-1, ch).mean(1) / 32768.0
        except Exception:
            import shutil
            import subprocess
            if not shutil.which("ffmpeg"):
                raise ValueError("Konnte %s nicht lesen. Unterstützt: wav, flac, ogg, mp3 (pip install soundfile); "
                                 "für m4a/aac bitte ffmpeg installieren oder vorher in WAV umwandeln." % path)
            raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "s16le", "-ac", "1", "-ar", str(sr), "-"],
                                 capture_output=True, check=True).stdout
            wav, in_sr = np.frombuffer(raw, "<i2").astype(np.float32) / 32768.0, sr
    return resample(wav, in_sr, sr)


def resample(wav, in_sr, sr=SR):
    if in_sr == sr:
        return wav.astype(np.float32)
    try:
        from math import gcd
        from scipy.signal import resample_poly
        g = gcd(int(in_sr), int(sr))
        return resample_poly(wav, sr // g, in_sr // g).astype(np.float32)
    except ImportError:  # einfacher NumPy-Ersatz: Tiefpass (gefenstertes sinc) + lineare Interpolation
        if in_sr > sr:
            n = 64
            t = np.arange(-n, n + 1)
            h = np.sinc(t * sr / in_sr) * np.hanning(2 * n + 1)
            wav = np.convolve(wav, h / h.sum(), mode="same")
        pos = np.arange(int(len(wav) * sr / in_sr)) * (in_sr / sr)
        return np.interp(pos, np.arange(len(wav)), wav).astype(np.float32)


def trim_silence(wav, top_db=40.0, pad=0.08, sr=SR):
    """Schneidet Stille an Anfang und Ende ab (relativ zum lautesten Rahmen)."""
    fl, hp = 1024, 256
    if len(wav) < fl * 2:
        return wav
    n = 1 + (len(wav) - fl) // hp
    idx = np.arange(fl)[None, :] + hp * np.arange(n)[:, None]
    rms = np.sqrt((wav[idx] ** 2).mean(axis=1) + 1e-12)
    db = 20 * np.log10(rms / (rms.max() + 1e-12) + 1e-12)
    keep = np.where(db > -top_db)[0]
    if len(keep) == 0:
        return wav
    a = max(0, keep[0] * hp - int(pad * sr))
    b = min(len(wav), keep[-1] * hp + fl + int(pad * sr))
    return wav[a:b]
