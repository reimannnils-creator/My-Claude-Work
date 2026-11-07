#!/usr/bin/env python3
"""
lotse_ipa.py – baut Lotse als .ipa auf GitHub Actions (macOS) und lädt sie herunter.

Ablauf:
  1. fragt App-Store-Connect-API-Schlüssel (.p8), Key ID, Issuer ID, Team ID, Bundle-ID ab
  2. legt diese als verschlüsselte GitHub-Secrets im Repo ab
  3. startet den Workflow .github/workflows/lotse-ipa.yml (über einen Tag)
  4. wartet, lädt die IPA in diesen Ordner und räumt auf (Tag, auf Wunsch Secrets)

Läuft mit reinem Python 3.8+ ohne Zusatzpakete (Windows, Mac, iPad mit a-Shell/Pythonista).
Die Verschlüsselung für GitHub-Secrets (libsodium „sealed box“) ist unten selbst implementiert.

Aufruf:  python3 lotse_ipa.py
Nicht geheime Eingaben merkt sich das Skript in lotse_ipa.json (neben dem Skript).
Der GitHub-Token und die .p8-Datei werden nie gespeichert.
"""

import base64, getpass, hashlib, io, json, os, secrets, sys, time, zipfile
import urllib.error, urllib.request

# ---------------------------------------------------------------- Einstellungen
REPO = "reimannnils-creator/My-Claude-Work"
BRANCH = "lotse-app"
DEFAULT_BUNDLE = "com.nilsreimann.lotse"
HERE = os.path.dirname(os.path.abspath(__file__))
CONFIG = os.path.join(HERE, "lotse_ipa.json")
SECRET_NAMES = ["ASC_KEY_P8", "ASC_KEY_ID", "ASC_ISSUER_ID", "ASC_TEAM_ID", "LOTSE_BUNDLE_ID"]


# ---------------------------------------------------------------- Sealed Box (libsodium-kompatibel)
# crypto_box_seal = X25519 + XSalsa20-Poly1305, Nonce = BLAKE2b-192(ephemeral_pk || recipient_pk)
P = 2**255 - 19

def _x25519(k: bytes, u: bytes) -> bytes:
    k = bytearray(k); k[0] &= 248; k[31] &= 127; k[31] |= 64
    k = int.from_bytes(k, "little")
    x1 = int.from_bytes(u, "little") & ((1 << 255) - 1)
    x2, z2, x3, z3, swap = 1, 0, x1, 1, 0
    for t in reversed(range(255)):
        kt = (k >> t) & 1
        swap ^= kt
        if swap: x2, x3, z2, z3 = x3, x2, z3, z2
        swap = kt
        a, b = (x2 + z2) % P, (x2 - z2) % P
        aa, bb = a * a % P, b * b % P
        e = (aa - bb) % P
        c, d = (x3 + z3) % P, (x3 - z3) % P
        da, cb = d * a % P, c * b % P
        x3 = (da + cb) ** 2 % P
        z3 = x1 * (da - cb) ** 2 % P
        x2 = aa * bb % P
        z2 = e * (aa + 121665 * e) % P
    if swap: x2, x3, z2, z3 = x3, x2, z3, z2
    return (x2 * pow(z2, P - 2, P) % P).to_bytes(32, "little")

def _rotl(v, c): return ((v << c) & 0xffffffff) | (v >> (32 - c))

def _salsa_rounds(x):
    x = list(x)
    def qr(a, b, c, d):
        x[b] ^= _rotl((x[a] + x[d]) & 0xffffffff, 7)
        x[c] ^= _rotl((x[b] + x[a]) & 0xffffffff, 9)
        x[d] ^= _rotl((x[c] + x[b]) & 0xffffffff, 13)
        x[a] ^= _rotl((x[d] + x[c]) & 0xffffffff, 18)
    for _ in range(10):
        qr(0, 4, 8, 12); qr(5, 9, 13, 1); qr(10, 14, 2, 6); qr(15, 3, 7, 11)
        qr(0, 1, 2, 3); qr(5, 6, 7, 4); qr(10, 11, 8, 9); qr(15, 12, 13, 14)
    return x

_SIGMA = [0x61707865, 0x3320646e, 0x79622d32, 0x6b206574]

def _words(b): return [int.from_bytes(b[i:i + 4], "little") for i in range(0, len(b), 4)]

def _state(key, inp16):
    k, n = _words(key), _words(inp16)
    return [_SIGMA[0], k[0], k[1], k[2], k[3], _SIGMA[1], n[0], n[1], n[2], n[3],
            _SIGMA[2], k[4], k[5], k[6], k[7], _SIGMA[3]]

def _hsalsa20(key, n16):
    x = _salsa_rounds(_state(key, n16))
    return b"".join(x[i].to_bytes(4, "little") for i in (0, 5, 10, 15, 6, 7, 8, 9))

def _salsa20_stream(key, n8, length):
    out, ctr = bytearray(), 0
    while len(out) < length:
        s = _state(key, n8 + ctr.to_bytes(8, "little"))
        x = _salsa_rounds(s)
        out += b"".join(((x[i] + s[i]) & 0xffffffff).to_bytes(4, "little") for i in range(16))
        ctr += 1
    return bytes(out[:length])

def _poly1305(key, msg):
    r = int.from_bytes(key[:16], "little") & 0x0ffffffc0ffffffc0ffffffc0fffffff
    s = int.from_bytes(key[16:], "little")
    p, acc = (1 << 130) - 5, 0
    for i in range(0, len(msg), 16):
        acc = (acc + int.from_bytes(msg[i:i + 16] + b"\x01", "little")) * r % p
    return ((acc + s) & ((1 << 128) - 1)).to_bytes(16, "little")

def sealed_box(recipient_pk: bytes, message: bytes) -> bytes:
    esk = secrets.token_bytes(32)
    epk = _x25519(esk, (9).to_bytes(32, "little"))
    shared = _x25519(esk, recipient_pk)
    k = _hsalsa20(shared, bytes(16))                      # crypto_box_beforenm
    nonce = hashlib.blake2b(epk + recipient_pk, digest_size=24).digest()
    subkey = _hsalsa20(k, nonce[:16])                     # XSalsa20
    stream = _salsa20_stream(subkey, nonce[16:], 32 + len(message))
    ct = bytes(a ^ b for a, b in zip(message, stream[32:]))
    tag = _poly1305(stream[:32], ct)
    return epk + tag + ct


# ---------------------------------------------------------------- GitHub-API
class GitHub:
    def __init__(self, token):
        self.token = token

    def call(self, method, path, body=None, raw=False):
        url = path if path.startswith("http") else "https://api.github.com" + path
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(url, data=data, method=method, headers={
            "Authorization": "Bearer " + self.token,
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "lotse-ipa-script"})
        if data is not None:
            req.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                payload = r.read()
        except urllib.error.HTTPError as e:
            msg = e.read().decode(errors="replace")[:300]
            raise SystemExit(f"GitHub-Fehler {e.code} bei {method} {path}: {msg}\n"
                             "Prüfe Token-Rechte: Actions, Secrets, Contents, Workflows (je Lesen+Schreiben).")
        if raw: return payload
        return json.loads(payload) if payload else {}

    def download(self, path):
        """Artefakt laden: GitHub leitet auf einen Speicher-Link um, der KEINEN Token bekommen darf."""
        class NoRedirect(urllib.request.HTTPRedirectHandler):
            def redirect_request(self, *a, **k): return None
        opener = urllib.request.build_opener(NoRedirect)
        req = urllib.request.Request("https://api.github.com" + path, headers={
            "Authorization": "Bearer " + self.token, "User-Agent": "lotse-ipa-script"})
        try:
            with opener.open(req, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (301, 302, 303, 307, 308):
                with urllib.request.urlopen(e.headers["Location"], timeout=300) as r:
                    return r.read()
            raise SystemExit(f"Download fehlgeschlagen ({e.code}).")


# ---------------------------------------------------------------- Eingaben
def ask(prompt, default=None, secret=False):
    shown = f" [{default}]" if default else ""
    val = (getpass.getpass if secret else input)(f"{prompt}{shown}: ").strip()
    return val or (default or "")

def load_config():
    try:
        with open(CONFIG) as f: return json.load(f)
    except Exception: return {}

def save_config(cfg):
    with open(CONFIG, "w") as f: json.dump(cfg, f, indent=2)


def main():
    print("Lotse → IPA über GitHub Actions\n")
    cfg = load_config()
    print("Modus:\n  1 = signierte IPA herunterladen\n  2 = signierte IPA + direkt zu TestFlight hochladen\n"
          "  3 = unsignierte IPA (ohne Apple-Schlüssel, nur für Sideloading)")
    mode = {"1": "ipa", "2": "upload", "3": "unsigned"}.get(ask("Auswahl", cfg.get("mode_choice", "1")))
    if not mode: raise SystemExit("Ungültige Auswahl.")

    token = os.environ.get("GITHUB_TOKEN") or ask("GitHub-Token (fine-grained, nur dieses Repo)", secret=True)
    if not token: raise SystemExit("Ohne GitHub-Token geht es nicht.")
    gh = GitHub(token)

    secrets_set = False
    if mode != "unsigned":
        p8_path = ask("Pfad zur .p8-Datei (AuthKey_XXXXXXXXXX.p8)", cfg.get("p8_path")).strip('"').strip("'")
        if not os.path.isfile(p8_path): raise SystemExit(f"Datei nicht gefunden: {p8_path}")
        p8 = open(p8_path, "rb").read()
        if b"BEGIN PRIVATE KEY" not in p8: raise SystemExit("Das ist keine .p8-Schlüsseldatei.")
        guess = os.path.basename(p8_path).replace("AuthKey_", "").replace(".p8", "")
        key_id = ask("Key ID", cfg.get("key_id") or (guess if len(guess) == 10 else None))
        issuer = ask("Issuer ID (App Store Connect → Benutzer und Zugriff → Integrationen)", cfg.get("issuer"))
        team = ask("Team ID (developer.apple.com → Account → Mitgliedschaft)", cfg.get("team"))
        bundle = ask("Bundle-ID", cfg.get("bundle", DEFAULT_BUNDLE))
        if not all([key_id, issuer, team, bundle]): raise SystemExit("Alle Felder werden gebraucht.")
        cfg.update(p8_path=p8_path, key_id=key_id, issuer=issuer, team=team, bundle=bundle)

        print("\nLege verschlüsselte Secrets im Repo ab …")
        pk = gh.call("GET", f"/repos/{REPO}/actions/secrets/public-key")
        values = {"ASC_KEY_P8": base64.b64encode(p8).decode(), "ASC_KEY_ID": key_id,
                  "ASC_ISSUER_ID": issuer, "ASC_TEAM_ID": team, "LOTSE_BUNDLE_ID": bundle}
        recipient = base64.b64decode(pk["key"])
        for name, value in values.items():
            enc = base64.b64encode(sealed_box(recipient, value.encode())).decode()
            gh.call("PUT", f"/repos/{REPO}/actions/secrets/{name}", {"encrypted_value": enc, "key_id": pk["key_id"]})
        secrets_set = True
    cfg["mode_choice"] = {"ipa": "1", "upload": "2", "unsigned": "3"}[mode]
    save_config(cfg)

    build = time.strftime("%y%m%d%H%M")          # steigt immer – Pflicht für jeden TestFlight-Upload
    tag = f"lotse-ipa-b{build}-{mode}"
    sha = gh.call("GET", f"/repos/{REPO}/git/ref/heads/{BRANCH}")["object"]["sha"]
    gh.call("POST", f"/repos/{REPO}/git/refs", {"ref": f"refs/tags/{tag}", "sha": sha})
    print(f"Build {build} gestartet (Tag {tag}). Dauer meist 10–20 Minuten.\n")

    run, t0 = None, time.time()
    try:
        while True:
            time.sleep(20)
            if run is None:
                runs = gh.call("GET", f"/repos/{REPO}/actions/runs?event=push&per_page=30")["workflow_runs"]
                run = next((r for r in runs if r.get("head_branch") == tag), None)
                if run is None:
                    if time.time() - t0 > 300: raise SystemExit("Workflow ist nicht gestartet. Liegt lotse-ipa.yml im Branch?")
                    print("  wartet auf Start …"); continue
                print(f"  Lauf: {run['html_url']}")
            run = gh.call("GET", f"/repos/{REPO}/actions/runs/{run['id']}")
            mins = int((time.time() - t0) // 60)
            if run["status"] != "completed":
                print(f"  {run['status']} … {mins} min"); continue
            break

        if run["conclusion"] != "success":
            raise SystemExit(f"Build fehlgeschlagen ({run['conclusion']}). Details: {run['html_url']}\n"
                             "Das Fehlerprotokoll liegt dort als Artefakt „lotse-ipa-log“.")

        arts = gh.call("GET", f"/repos/{REPO}/actions/runs/{run['id']}/artifacts")["artifacts"]
        art = next((a for a in arts if a["name"] == "lotse-ipa"), None)
        if not art: raise SystemExit("Kein IPA-Artefakt gefunden.")
        print("Lade IPA herunter …")
        blob = gh.download(f"/repos/{REPO}/actions/artifacts/{art['id']}/zip")
        with zipfile.ZipFile(io.BytesIO(blob)) as z:
            for n in z.namelist():
                if n.endswith(".ipa"):
                    dest = os.path.join(HERE, os.path.basename(n))
                    with open(dest, "wb") as f: f.write(z.read(n))
                    print(f"\nFertig: {dest}  ({os.path.getsize(dest) / 1e6:.1f} MB)")
        if mode == "upload":
            print("Zusätzlich an App Store Connect hochgeladen – in TestFlight erscheint der Build nach 5–30 Minuten.")
    finally:
        try: gh.call("DELETE", f"/repos/{REPO}/git/refs/tags/{tag}")
        except SystemExit: pass
        if secrets_set and ask("\nApple-Schlüssel jetzt wieder aus GitHub löschen? (j/n)", "j").lower().startswith("j"):
            for name in SECRET_NAMES:
                try: gh.call("DELETE", f"/repos/{REPO}/actions/secrets/{name}")
                except SystemExit: pass
            print("Secrets gelöscht.")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nAbgebrochen.")
