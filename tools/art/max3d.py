"""max3d.py – echter 3D-Piks für Maxvok (Raymarching mit numpy, kein KI-Bildmodell).

Piks als Körper aus weichen Formen (Abstandsfelder): glänzend-schwarzer Rumpf mit Stacheln, perlweißes Gesicht,
Bauch, Hände und Füße, große Glasaugen in Cyan. Beleuchtung wie im Max-Startbild: kaltes Randlicht in Cyan, Lila und Grün,
Spiegelung einer farbigen Umgebung. Ausgabe: PNG mit Alpha (der Boden-Spiegel und der Glow entstehen in der App).

Koordinaten: x rechts, y oben, z zum Betrachter. Einheit: Kopfbreite ≈ 1,2.
Aufruf:  python3 max3d.py --size 512 --yaw 0 --out piks.png
         python3 max3d.py --frames 17 --size 640 --out-dir frames   (Drehbilder von -40 bis +40 Grad)
         python3 max3d.py --icon --size 1024 --out icon.png            (Symbol: Kopf nah, schwarzer Grund)
"""
import argparse
import math
import os
import sys
import numpy as np
from PIL import Image

F = np.float32

# ============================================================================ Hilfen

def length(v):
    return np.sqrt(np.sum(v * v, axis=-1))


def norm(v):
    return v / np.maximum(length(v), 1e-6)[..., None]


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b * (1 - h) + a * h - k * h * (1 - h)


def sd_sphere(p, c, r):
    return length(p - c) - r


def sd_ellipsoid(p, c, r):
    q = (p - c) / r
    k0 = length(q)
    k1 = length(q / r)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)


def sd_capsule(p, a, b, r):
    pa = p - a
    ba = b - a
    h = np.clip(np.sum(pa * ba, axis=-1) / np.sum(ba * ba), 0.0, 1.0)
    return length(pa - ba * h[..., None]) - r


def spiky(p, c, r, amp, na, nb, power, lo=-1.2, hi=1.2):
    """Ellipsoid mit Stacheln: Aufschlag nach der Richtung (Längen- und Breitengrad)."""
    q = (p - c) / r
    u = q / np.maximum(length(q), 1e-6)[..., None]
    th = np.arctan2(u[..., 0], u[..., 2])
    ph = np.arcsin(np.clip(u[..., 1], -1, 1))
    s = (0.5 + 0.5 * np.cos(na * th)) * (0.5 + 0.5 * np.cos(nb * ph))
    d = sd_ellipsoid(p, c, r)
    return d - amp * np.power(s, power)


# ============================================================================ Szene

CAM_Z = 6.2
LOOK = {"mode": "black"}
GAMMA = 1.65
EYE_C = (0.225, 0.62, 0.55)
EYE_R = 0.165


def sd_round_cone(p, a, b, r1, r2):
    """Runder Kegel (Stachel) von a (dick, r1) nach b (Spitze, r2)."""
    ba = b - a
    l2 = float(np.dot(ba, ba))
    rr = r1 - r2
    a2 = l2 - rr * rr
    il2 = 1.0 / l2
    pa = p - a
    y = np.sum(pa * ba, axis=-1)
    z = y - l2
    w = pa * l2 - ba[None, :] * y[..., None]
    x2 = np.sum(w * w, axis=-1)
    y2 = y * y * l2
    z2 = z * z * l2
    k = np.sign(rr) * rr * rr * x2
    d3 = (np.sqrt(np.maximum(x2 * a2 * il2, 0)) + y * rr) * il2 - r1
    d1 = np.sqrt(x2 + z2) * il2 - r2
    d2 = np.sqrt(x2 + y2) * il2 - r1
    out = np.where(np.sign(z) * a2 * z2 > k, d1, np.where(np.sign(y) * a2 * y2 < k, d2, d3))
    return out


def make_spikes():
    """Stacheln auf Rücken und Scheitel: gleichmäßig verteilt (Fibonacci), nach außen gerichtet."""
    c = np.array([0.0, 0.22, -0.30], F)
    r = np.array([0.76, 0.84, 0.54], F)
    pts = []
    n = 420
    ga = math.pi * (3 - math.sqrt(5))
    for i in range(n):
        y = 1 - 2 * (i + 0.5) / n
        rad = math.sqrt(max(0.0, 1 - y * y))
        th = ga * i
        u = np.array([math.cos(th) * rad, y, math.sin(th) * rad], F)
        # nur Rücken und Scheitel: nicht vorn (z > 0.30), nicht unten
        if u[2] > 0.26 or u[1] < -0.40:
            continue
        pos = c + u * r
        g = norm(u / r)  # Ellipsoid-Normale
        # Stacheln neigen sich leicht nach oben/hinten
        d = norm(g + np.array([0, 0.45, -0.12], F))
        ln = 0.30 + 0.07 * math.sin(i * 1.7)
        pts.append((pos - g * 0.06, pos + d * ln))
    return pts


def make_crown():
    """Stirnfransen: eine Reihe kurzer Stacheln quer über dem Kopf, rahmt das Gesicht wie bei einem echten Igel."""
    pts = []
    for k in range(15):
        t = -1.0 + 2.0 * k / 14
        ang = t * 1.05
        base = np.array([math.sin(ang) * 0.60, 0.98 - 0.16 * t * t, 0.30 + 0.0 * t], F)
        d = norm(np.array([math.sin(ang) * 0.55, 0.65, 0.62], F))
        pts.append((base - d * 0.05, base + d * 0.26))
    return pts


SPIKES = make_spikes() + make_crown()


def scene(p, want_mat=False):
    """Abstand zur Szene. mat: 0 schwarzer Lack (der ganze Körper, EIN zusammenhängendes Mesh), 2 Auge, 3 Nase."""
    P = lambda *v: np.array(v, dtype=F)
    # Rumpf und Kopf: ein runder Körper, vorn etwas voller (Bauch), alles weich ineinander
    torso = sd_ellipsoid(p, P(0, -0.46, 0.06), P(0.66, 0.72, 0.62))
    dome = sd_ellipsoid(p, P(0, 0.22, -0.30), P(0.76, 0.84, 0.54))
    body = smin(torso, dome, 0.16)
    head = sd_ellipsoid(p, P(0, 0.58, 0.14), P(0.62, 0.52, 0.52))
    snout = sd_ellipsoid(p, P(0, 0.42, 0.72), P(0.19, 0.15, 0.30))
    body = smin(body, smin(head, snout, 0.12), 0.14)
    for sx in (-1, 1):
        # Arm mit Pfote: ein Strang, der aus dem Rumpf wächst
        arm = sd_capsule(p, P(sx * 0.46, -0.10, 0.10), P(sx * 0.86, -0.56, 0.34), 0.17)
        paw = sd_sphere(p, P(sx * 0.88, -0.60, 0.36), 0.20)
        body = smin(body, smin(arm, paw, 0.12), 0.16)
        # Bein mit Fuß
        leg = sd_capsule(p, P(sx * 0.30, -0.80, 0.10), P(sx * 0.31, -1.06, 0.30), 0.22)
        foot = sd_ellipsoid(p, P(sx * 0.31, -1.12, 0.32), P(0.28, 0.14, 0.36))
        body = smin(body, smin(leg, foot, 0.10), 0.16)
        ear = sd_sphere(p, P(sx * 0.58, 0.96, 0.10), 0.15)
        body = smin(body, ear, 0.09)
    for a, b in SPIKES:
        body = smin(body, sd_round_cone(p, a, b, 0.115, 0.012), 0.045)
    eye_l = sd_sphere(p, P(-EYE_C[0], EYE_C[1], EYE_C[2]), EYE_R)
    eye_r = sd_sphere(p, P(EYE_C[0], EYE_C[1], EYE_C[2]), EYE_R)
    eyes = np.minimum(eye_l, eye_r)
    nose = sd_sphere(p, P(0, 0.46, 1.0), 0.088)
    if not want_mat:
        return np.minimum(body, np.minimum(eyes, nose))
    stack = np.stack([body, eyes, nose], axis=-1)
    return stack.min(axis=-1), np.array([0, 2, 3])[stack.argmin(axis=-1)]


# ============================================================================ Umgebung und Licht

def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def env(d):
    """Farbige Studio-Umgebung (Blickrichtung d, normiert): Softboxen in Weiß, Cyan, Lila, Grün."""
    x, y, z = d[..., 0], d[..., 1], d[..., 2]
    col = np.zeros(d.shape, dtype=F) + F(0.012)
    # oben: weiße Softbox
    top = smooth(0.55, 0.92, y) * smooth(1.0, 0.35, np.abs(x))
    col += top[..., None] * np.array([1.0, 1.0, 1.0], F) * F(1.6)
    # links hinten: Lila
    pl = smooth(-0.15, -0.75, x) * smooth(0.5, -0.3, z) * smooth(-0.6, 0.1, y)
    col += pl[..., None] * np.array([0.65, 0.22, 1.0], F) * F(1.9)
    # rechts: Cyan
    cy = smooth(0.15, 0.75, x) * smooth(0.9, -0.1, z) * smooth(-0.5, 0.2, y)
    col += cy[..., None] * np.array([0.10, 0.85, 1.0], F) * F(2.0)
    # unten: Grün (der Boden leuchtet)
    gr = smooth(-0.15, -0.8, y)
    col += gr[..., None] * np.array([0.12, 1.0, 0.55], F) * F(1.1)
    # vorn: kleine weiße Lichtfläche, gibt den Glanzpunkt auf Augen und Stirn
    fr = smooth(0.80, 0.96, z) * smooth(0.55, 0.15, np.abs(x - 0.25)) * smooth(-0.1, 0.5, y)
    col += fr[..., None] * F(1.4)
    return col


LIGHTS = [  # Richtung zur Lichtquelle (normiert später), Farbe, Stärke
    (np.array([-0.45, 0.75, 0.75], F), np.array([1.0, 1.0, 1.0], F), 1.0),
    (np.array([0.95, 0.20, -0.25], F), np.array([0.15, 0.85, 1.0], F), 1.1),
    (np.array([-0.95, 0.10, -0.30], F), np.array([0.65, 0.25, 1.0], F), 1.0),
]


def shade(pm, nm, vm, mat, R):
    """Farbe in Modellraum (pm, nm) für Blickrichtung vm (zeigt zur Kamera). R dreht Modell → Welt."""
    n = nm @ R.T
    v = vm @ R.T
    pw = pm @ R.T
    ndv = np.clip(np.sum(n * v, axis=-1), 0.0, 1.0)
    fres = np.power(1.0 - ndv, 4.0)
    refl = norm(2.0 * np.sum(n * v, axis=-1)[..., None] * n - v)
    e = env(refl)
    # Umgebungsverdeckung grob: Kontakt unten und innen dunkler
    col = np.zeros(pm.shape, dtype=F)
    # Grundfarbe und Glanz je Material
    black = LOOK["mode"] == "black"
    dark = (mat == 0) | ((mat == 1) & black)
    pearl = (mat == 1) & (not black)
    eye = (mat == 2)
    nose = (mat == 3)
    # dunkel-chrom (Lack): Gesicht und Bauch etwas heller als der Rücken, damit die Figur lesbar bleibt
    if dark.any():
        i = dark
        face = (mat[i] == 1)[..., None]
        base = np.where(face, np.array([0.030, 0.038, 0.085], F), np.array([0.016, 0.020, 0.052], F))
        f0 = F(0.045)
        F_ = (f0 + (1 - f0) * fres[i])[..., None]
        c = base + e[i] * F_ * F(0.55)
        nx = n[i][..., 0]
        ny = n[i][..., 1]
        rim = np.power(1.0 - ndv[i], 3.6)[..., None]
        rc = (np.array([0.65, 0.22, 1.0], F) * smooth(0.1, -0.8, nx)[..., None]
              + np.array([0.12, 0.85, 1.0], F) * smooth(-0.1, 0.8, nx)[..., None]
              + np.array([0.15, 1.0, 0.55], F) * smooth(-0.1, -0.9, ny)[..., None])
        c = c + rim * rc * F(0.95)
        for ld, lc, ls in LIGHTS:
            l = ld / np.linalg.norm(ld)
            h = norm(l + v[i])
            nl = np.clip(np.sum(n[i] * l, axis=-1), 0, 1)
            spec = np.power(np.clip(np.sum(n[i] * h, axis=-1), 0, 1), 110.0)
            c = c + (nl[..., None] * lc * F(0.035) + spec[..., None] * lc * F(1.0)) * ls
        col[i] = c
    if pearl.any():
        i = pearl
        base = np.array([0.96, 0.97, 1.0], F)
        lit = np.zeros((int(i.sum()), 3), F)
        for ld, lc, ls in LIGHTS:
            l = ld / np.linalg.norm(ld)
            nl = np.clip(np.sum(n[i] * l, axis=-1), 0, 1)
            lit += nl[..., None] * lc * F(0.55) * ls
        lit += np.array([0.24, 0.26, 0.34], F)
        h = norm(np.array([-0.45, 0.75, 0.75], F) / 1.0 + v[i])
        spec = np.power(np.clip(np.sum(n[i] * h, axis=-1), 0, 1), 60.0)[..., None]
        c = base * np.clip(lit, 0, 1.25) + e[i] * (F(0.10) + F(0.5) * fres[i][..., None]) + spec * F(0.45)
        col[i] = c
    if eye.any():
        i = eye
        cx = np.where(pm[i][..., 0] < 0, -EYE_C[0], EYE_C[0])
        cm = np.stack([cx, np.full(cx.shape, EYE_C[1], F), np.full(cx.shape, EYE_C[2], F)], axis=-1)
        loc = (pm[i] - cm) / EYE_R
        axis = norm(np.stack([np.zeros_like(cx), np.full(cx.shape, 0.10, F), np.ones_like(cx)], axis=-1))
        ca = np.clip(np.sum(norm(loc) * axis, axis=-1), -1, 1)
        ang = np.arccos(ca)
        pupil = smooth(0.46, 0.40, ang)
        glow = smooth(1.05, 0.0, ang)[..., None]
        deep = np.array([0.02, 0.42, 0.78], F)
        bright = np.array([0.55, 1.0, 1.0], F)
        c = deep[None, :] * (1 - glow) + bright[None, :] * glow
        c = c * (F(0.75) + F(0.35) * ndv[i][..., None])
        ringc = smooth(0.62, 0.50, ang) * smooth(0.36, 0.52, ang)
        c = c + ringc[..., None] * np.array([0.0, 0.18, 0.30], F)
        c = c * (1 - pupil[..., None]) + np.array([0.004, 0.012, 0.03], F) * pupil[..., None]
        l1 = norm(np.array([-0.45, 0.75, 0.75], F))
        h = norm(l1 + v[i])
        sp = np.power(np.clip(np.sum(n[i] * h, axis=-1), 0, 1), 220.0)
        c = c + sp[..., None] * F(1.8)
        l2 = norm(np.array([0.55, -0.30, 0.8], F))
        h2 = norm(l2 + v[i])
        sp2 = np.power(np.clip(np.sum(n[i] * h2, axis=-1), 0, 1), 400.0)
        c = c + sp2[..., None] * F(0.8)
        col[i] = c
    if nose.any():
        i = nose
        base = np.array([0.015, 0.02, 0.04], F)
        c = base + e[i] * (F(0.12) + F(0.7) * fres[i][..., None])
        l = norm(np.array([-0.45, 0.75, 0.75], F))
        h = norm(l + v[i])
        spec = np.power(np.clip(np.sum(n[i] * h, axis=-1), 0, 1), 140.0)[..., None]
        col[i] = c + spec * F(1.2)
    return col


# ============================================================================ Rendern

def rot_y(deg):
    a = math.radians(deg)
    return np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]], dtype=F)


def rot_x(deg):
    a = math.radians(deg)
    return np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]], dtype=F)


def render(size=512, yaw=0.0, pitch=0.0, zoom=1.0, ss=2, cam_y=0.08, target=(0.0, -0.05, 0.0), fov_scale=1.0, bg=None):
    """RGBA-Bild (size x size). zoom > 1 näher heran (Symbol)."""
    N = size * ss
    R = rot_y(yaw) @ rot_x(pitch)          # Modell → Welt
    ys, xs = np.mgrid[0:N, 0:N].astype(F)
    u = (xs + 0.5) / N * 2 - 1
    v = -((ys + 0.5) / N * 2 - 1)
    half = 1.62 / zoom * fov_scale          # halbe Bildbreite auf der Zielebene
    tgt = np.array(target, F)
    cam = np.array([0.0, cam_y, CAM_Z], F)
    fwd = norm(tgt - cam)
    right = norm(np.cross(fwd, np.array([0, 1, 0], F)))
    up = np.cross(right, fwd)
    # Ray-Richtungen (Perspektive, Brennweite aus Abstand und halber Breite)
    dist = np.linalg.norm(tgt - cam)
    dirs = norm(fwd[None, None, :] * dist + right[None, None, :] * (u[..., None] * half) + up[None, None, :] * (v[..., None] * half))
    o = np.broadcast_to(cam, dirs.shape).reshape(-1, 3)
    d = dirs.reshape(-1, 3)
    # in den Modellraum
    om = o @ R
    dm = d @ R
    t = np.full(om.shape[0], 3.2, F)
    active = np.arange(om.shape[0])
    hit = np.zeros(om.shape[0], bool)
    for it in range(110):
        if active.size == 0:
            break
        p = om[active] + dm[active] * t[active][:, None]
        dd = scene(p)
        h = dd < 0.0016
        hit[active[h]] = True
        t[active] += np.maximum(dd, 0.0012) * F(0.8)
        keep = (~h) & (t[active] < 9.5)
        active = active[keep]
    idx = np.where(hit)[0]
    img = np.zeros((om.shape[0], 4), F)
    if idx.size:
        p = om[idx] + dm[idx] * t[idx][:, None]
        _, mat = scene(p, True)
        e = F(0.0016)
        k = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], F)
        nrm = np.zeros_like(p)
        for kk in k:
            nrm += kk * scene(p + kk * e)[..., None]
        nrm = norm(nrm)
        vv = -dm[idx]
        col = shade(p, nrm, vv, mat, R)
        # Tonwert: weiches Abschneiden der Lichter
        col = col / (1.0 + col * 0.35)
        col = np.power(np.clip(col, 0, 1), 1 / GAMMA)
        img[idx, :3] = col
        img[idx, 3] = 1.0
    img = img.reshape(N, N, 4)
    if ss > 1:
        img = img.reshape(size, ss, size, ss, 4).mean(axis=(1, 3))
        # vormultipliziert mitteln: Farbe nach Alpha gewichten
    a = img[..., 3:4]
    rgb = np.where(a > 1e-4, img[..., :3] / np.maximum(a, 1e-4), 0)
    out = np.concatenate([np.clip(rgb, 0, 1), a], axis=-1)
    return (out * 255 + 0.5).astype(np.uint8)


def save(arr, path):
    Image.fromarray(arr, "RGBA").save(path, optimize=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--size", type=int, default=512)
    ap.add_argument("--yaw", type=float, default=0.0)
    ap.add_argument("--pitch", type=float, default=0.0)
    ap.add_argument("--ss", type=int, default=2)
    ap.add_argument("--out", default="piks.png")
    ap.add_argument("--frames", type=int, default=0)
    ap.add_argument("--out-dir", default="frames")
    ap.add_argument("--span", type=float, default=40.0)
    ap.add_argument("--part", default="0/1", help="k/n: nur Bilder mit i %% n == k (zum Aufteilen auf Kerne)")
    a = ap.parse_args()
    if a.frames:
        os.makedirs(a.out_dir, exist_ok=True)
        pk, pn = (int(x) for x in a.part.split("/"))
        for i in range(a.frames):
            if i % pn != pk:
                continue
            yaw = -a.span + 2 * a.span * i / (a.frames - 1)
            arr = render(a.size, yaw, a.pitch, ss=a.ss)
            save(arr, os.path.join(a.out_dir, f"f{i:02d}.png"))
            print("frame", i, round(yaw, 1), flush=True)
    else:
        save(render(a.size, a.yaw, a.pitch, ss=a.ss), a.out)


if __name__ == "__main__":
    main()
