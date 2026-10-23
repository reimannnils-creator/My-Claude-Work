"""Villager Talk Bridge – talk to Minecraft villagers with your voice.

Runs on a PC next to Minecraft Bedrock (Windows/macOS/Linux) together with the "Villager Talk" add-on:

    python villager_talk_bridge.py            then in Minecraft:  /connect localhost:19131

* microphone -> speech recognition (faster-whisper, German/English)
* the nearest villager (from the add-on: name, profession, village, time of day, ...) answers via
  Claude Haiku 5.5, remembers the conversation
* the answer is spoken with the villager voice (villagertts) and shown as a speech bubble in the game
* typing in the chat next to a villager works as well

Minecraft on another device (iPad, console): start the bridge on the PC and use
/connect <IP of the PC>:19131 – voice and microphone are then the PC's.
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import json
import os
import queue
import re
import sys
import threading
import time
import uuid

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)                                   # bundled villagertts package
sys.path.insert(0, os.path.join(HERE, "..", "..", ".."))   # running from the repository

API_KEY = "__ANTHROPIC_API_KEY__"   # filled in by the build for a personal copy; else ANTHROPIC_API_KEY / api_key.txt
MODEL = "claude-haiku-5-5"
PORT = 19131
STATE_DIR = os.path.join(os.path.expanduser("~"), ".villager_talk")
MAX_TURNS = 10                       # remembered exchanges per villager


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


def api_key() -> str:
    if API_KEY and not API_KEY.startswith("__"):
        return API_KEY
    if os.environ.get("ANTHROPIC_API_KEY"):
        return os.environ["ANTHROPIC_API_KEY"]
    f = os.path.join(HERE, "api_key.txt")
    if os.path.exists(f):
        return open(f, encoding="utf-8").read().strip()
    sys.exit("Kein API-Key: ANTHROPIC_API_KEY setzen oder api_key.txt neben das Skript legen.")


def fnv1a(s: str) -> int:
    """Same hash as the add-on (voice style per villager)."""
    h = 0x811C9DC5
    for ch in s.encode("utf-8"):
        h ^= ch
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


# ====================================================================== Claude (the villager's mind)
PERSONA = """You are {name}, a villager in Minecraft. You are {who}. You live in a {village} village \
(biome: {biome}). It is {daytime} on day {day}.{nearby}
The player {player} is standing {distance} blocks in front of you{holding}.

How you talk:
- Like a Minecraft villager: short, simple, friendly but a little grumpy or funny. You often say "Hmm", "Hrmm" or "Hm?".
- You care about your work as {profession}, emeralds, trades, your village, beds, bread, iron golems, \
and zombies or pillagers at night. You know only the Minecraft world.
- Answer in the language the player uses (German or English).
- One to three short sentences, at most 200 characters. Plain spoken words only: no emojis, no lists, \
no markdown, no actions in asterisks.
- Stay in character. You cannot give items or do things in the game, so never promise that; you can \
offer to trade, give advice, gossip about the village, or ask the player something back.
- The player's words come from speech recognition and may contain mistakes; guess what was meant.
- Keep it family friendly."""


def describe(ctx: dict) -> dict:
    v, w, p = ctx["villager"], ctx.get("world", {}), ctx.get("player", {})
    t = w.get("time_of_day", 6000)
    daytime = ("early morning" if t < 2000 else "morning" if t < 5000 else "midday" if t < 7000 else
               "afternoon" if t < 11000 else "evening" if t < 13000 else "night" if t < 23000 else "dawn")
    if v["type"].startswith("zombie"):
        who = "a zombie villager: groaning, slow, sad and hungry, but you remember your old village life and want to be cured with a golden apple"
    elif v["type"] == "wandering_trader":
        who = "the wandering trader: mysterious, travels with two llamas, sells rare things for emeralds"
    else:
        who = ("a baby villager: playful, curious, says simple things, loves to run around" if v.get("baby")
               else f"a {v['profession']}" + (" (you do no work at all and are a bit silly)" if v["profession"] == "nitwit" else ""))
    bits = []
    if w.get("villagers_nearby", 0) > 0:
        bits.append(f"{w['villagers_nearby']} other villagers are nearby")
    if w.get("iron_golems_nearby"):
        bits.append("an iron golem is close")
    if w.get("zombies_nearby"):
        bits.append(f"DANGER: {w['zombies_nearby']} zombies are close!")
    if w.get("cats_nearby"):
        bits.append("a cat is around")
    holding = p.get("holding", "nothing")
    return {
        "name": v.get("name", "Villager"), "who": who, "village": v.get("village", "plains"),
        "biome": w.get("biome", "unknown").replace("_", " "), "daytime": daytime, "day": w.get("day", 1),
        "nearby": (" " + "; ".join(bits) + ".") if bits else "",
        "player": p.get("name", "the player"), "distance": v.get("distance", 2),
        "holding": "" if holding == "nothing" else f", holding {holding.replace('minecraft:', '').replace('_', ' ')}",
        "profession": v.get("profession", "villager"),
    }


class Brain:
    def __init__(self):
        import anthropic
        self.client = anthropic.Anthropic(api_key=api_key())
        os.makedirs(STATE_DIR, exist_ok=True)
        self.path = os.path.join(STATE_DIR, "history.json")
        try:
            self.history = json.load(open(self.path, encoding="utf-8"))
        except (OSError, ValueError):
            self.history = {}
        self.lock = threading.Lock()

    def reply(self, ctx: dict, text: str) -> str:
        import anthropic
        vid = ctx["villager"]["id"]
        system = PERSONA.format(**describe(ctx))
        with self.lock:
            hist = list(self.history.get(vid, []))
        messages = hist + [{"role": "user", "content": text}]
        try:
            r = self.client.messages.create(
                model=MODEL,
                max_tokens=1024,
                system=system,
                messages=messages,
                output_config={"effort": "low"},     # quick, short chat answers
            )
        except anthropic.AuthenticationError:
            log("Claude: API-Key ungültig.")
            return "Hrmm... my head is empty today."
        except anthropic.RateLimitError:
            log("Claude: Rate-Limit – kurz warten.")
            return "Hmm... wait a moment, please."
        except anthropic.APIStatusError as e:
            log("Claude-Fehler:", e.status_code, e.message)
            return "Hmm? Hrmm..."
        except anthropic.APIConnectionError as e:
            log("Keine Verbindung zu Claude:", e)
            return "Hrmm... I cannot think right now."
        if r.stop_reason == "refusal":
            return "Hrmm. Let us talk about something else."
        answer = " ".join(b.text for b in r.content if getattr(b, "type", "") == "text").strip()
        answer = clean(answer) or "Hmm."
        with self.lock:
            turns = self.history.setdefault(vid, [])
            turns += [{"role": "user", "content": text}, {"role": "assistant", "content": answer}]
            self.history[vid] = turns[-2 * MAX_TURNS:]
            try:
                json.dump(self.history, open(self.path, "w", encoding="utf-8"), ensure_ascii=False)
            except OSError:
                pass
        return answer


def clean(text: str, limit: int = 260) -> str:
    """One plain line the villager can say (no markdown/emojis/asterisk actions), cut at a sentence end."""
    t = re.sub(r"\*[^*]{0,80}\*", " ", text)
    t = re.sub(r"[#*_`>\[\]]", "", t)
    t = re.sub(r"[\U0001F300-\U0001FAFF☀-➿]", "", t)
    t = re.sub(r"\s+", " ", t).strip()
    if len(t) > limit:
        cut = max(t.rfind(c, 0, limit) for c in ".!?")
        t = t[: cut + 1] if cut > 40 else t[:limit].rsplit(" ", 1)[0] + "..."
    return t


# ====================================================================== voice (villager TTS)
class Voice:
    def __init__(self, play: bool = True):
        from villagertts import VillagerTTS
        self.VillagerTTS = VillagerTTS
        self.cache = {}
        self.play_audio = play
        self.speaking = threading.Event()
        self.sd = None
        if play:
            try:
                import sounddevice as sd
                self.sd = sd
            except (ImportError, OSError) as e:
                log("Kein Audio-Ausgang (sounddevice):", e, "– Antworten nur als Text.")

    def synth(self, text: str, style: str):
        style = style if style in ("villager", "tief", "hoch") else "villager"
        if style not in self.cache:
            self.cache[style] = self.VillagerTTS(lang="auto", mode="speech", voice=style)
        sp = self.cache[style].synthesize(text)
        return sp.samples.astype(np.float32), sp.sr

    def play(self, samples, sr):
        """Play and block until done; the microphone ignores everything meanwhile."""
        self.speaking.set()
        try:
            if self.sd is not None:
                self.sd.play(samples, sr)
                self.sd.wait()
            else:
                time.sleep(len(samples) / sr)
        finally:
            time.sleep(0.25)
            self.speaking.clear()


# ====================================================================== ears (microphone + speech recognition)
HALLUCINATIONS = {"", "thank you.", "thanks for watching!", "untertitel im auftrag des zdf, 2017",
                  "untertitel der amara.org-community", "vielen dank.", "you", "bye.", "tschüss."}


class Ears:
    SR = 16000
    FRAME = 480                         # 30 ms

    def __init__(self, on_start, on_text, voice: Voice, model="small", device=None, ptt=False):
        from faster_whisper import WhisperModel
        log(f"Lade Spracherkennung ({model}) …")
        self.whisper = WhisperModel(model, device="cpu", compute_type="int8")
        self.on_start, self.on_text, self.voice = on_start, on_text, voice
        self.device, self.ptt = device, ptt
        self.q = queue.Queue()

    def transcribe(self, audio: np.ndarray):
        segs, info = self.whisper.transcribe(audio.astype(np.float32), beam_size=1, vad_filter=True)
        segs = [s for s in segs if s.no_speech_prob < 0.6 and s.avg_logprob > -1.1]
        text = " ".join(s.text.strip() for s in segs).strip()
        if text.lower() in HALLUCINATIONS or len(re.findall(r"\w", text)) < 2:
            return None, info.language
        return text, info.language

    def start(self):
        import sounddevice as sd
        self.stream = sd.InputStream(samplerate=self.SR, channels=1, blocksize=self.FRAME, dtype="float32",
                                     device=self.device, callback=lambda d, *_: self.q.put(d[:, 0].copy()))
        self.stream.start()
        threading.Thread(target=self._ptt_loop if self.ptt else self._vad_loop, daemon=True).start()
        log("Mikrofon an." + (" Push-to-Talk: Enter drücken, sprechen, Enter drücken." if self.ptt else
                              " Sprich einfach in der Nähe eines Villagers."))

    def _finish(self, frames):
        audio = np.concatenate(frames)
        if len(audio) < 0.35 * self.SR:
            return
        text, lang = self.transcribe(audio)
        if text:
            self.on_text(text, lang)

    def _vad_loop(self):
        floor, pre, frames = 0.003, [], []
        loud = quiet = 0
        talking = False
        while True:
            f = self.q.get()
            if self.voice.speaking.is_set():          # never listen to our own villager
                talking, frames, loud, quiet = False, [], 0, 0
                continue
            rms = float(np.sqrt(np.mean(f * f)) + 1e-9)
            if not talking:
                floor = 0.995 * floor + 0.005 * rms if rms < floor * 3 else floor * 1.001
                thr = max(floor * 3.5, 0.008)
                pre = (pre + [f])[-10:]
                loud = loud + 1 if rms > thr else 0
                if loud >= 4:
                    talking, frames, quiet = True, list(pre), 0
                    self.on_start()
            else:
                frames.append(f)
                thr = max(floor * 3.5, 0.008)
                quiet = quiet + 1 if rms < thr * 0.7 else 0
                if quiet > 27 or len(frames) > 20 * self.SR / self.FRAME:   # 0.8 s silence or 20 s
                    talking, loud = False, 0
                    threading.Thread(target=self._finish, args=(frames,), daemon=True).start()
                    frames = []

    def _ptt_loop(self):
        while True:
            input()
            while not self.q.empty():
                self.q.get()
            self.on_start()
            log("Aufnahme … (Enter zum Beenden)")
            frames, stop = [], threading.Event()
            threading.Thread(target=lambda: (input(), stop.set()), daemon=True).start()
            while not stop.is_set():
                try:
                    frames.append(self.q.get(timeout=0.1))
                except queue.Empty:
                    pass
            if frames:
                self._finish(frames)


# ====================================================================== Minecraft (websocket, /connect)
class Minecraft:
    def __init__(self, encrypt=False):
        self.ws = None
        self.pending = {}
        self.encrypt = encrypt
        self.cipher = None
        self.on_chat = None
        self.host_name = None

    @property
    def connected(self):
        return self.ws is not None

    async def _send(self, obj):
        data = json.dumps(obj)
        if self.cipher:
            await self.ws.send(self.cipher[0].update(data.encode()))
        else:
            await self.ws.send(data)

    async def command(self, line: str, timeout=6.0):
        """Run a command as the connected player; returns (statusCode, statusMessage)."""
        if not self.ws:
            return -1, "not connected"
        rid = str(uuid.uuid4())
        fut = asyncio.get_running_loop().create_future()
        self.pending[rid] = fut
        await self._send({
            "header": {"version": 1, "requestId": rid, "messagePurpose": "commandRequest", "messageType": "commandRequest"},
            "body": {"version": 1, "commandLine": line, "origin": {"type": "player"}},
        })
        try:
            body = await asyncio.wait_for(fut, timeout)
        except asyncio.TimeoutError:
            return -2, "timeout"
        finally:
            self.pending.pop(rid, None)
        return body.get("statusCode", 0), body.get("statusMessage", "")

    async def _enable_encryption(self):
        """Encrypted websocket (setting "Require Encrypted Websockets"): ECDH P-384 + AES-256-CFB8."""
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import ec
        from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
        key = ec.generate_private_key(ec.SECP384R1())
        pub = key.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
        salt = os.urandom(16)
        code, msg = await self.command(f'enableencryption "{base64.b64encode(pub).decode()}" "{base64.b64encode(salt).decode()}"')
        client_pub = self._last_public_key
        if not client_pub:
            raise RuntimeError(f"Verschlüsselung abgelehnt ({code}: {msg})")
        peer = serialization.load_der_public_key(base64.b64decode(client_pub))
        shared = key.exchange(ec.ECDH(), peer)
        h = hashes.Hash(hashes.SHA256())
        h.update(salt + shared)
        k = h.finalize()
        c = Cipher(algorithms.AES(k), modes.CFB8(k[:16]))
        self.cipher = (c.encryptor(), c.decryptor())
        log("Websocket verschlüsselt.")

    async def handler(self, ws):
        if self.ws is not None:
            await ws.close()
            return
        self.ws = ws
        self._last_public_key = None
        log("Minecraft verbunden.")
        reader = asyncio.create_task(self._reader(ws))
        try:
            if self.encrypt:
                await self._enable_encryption()
            await self._send({"header": {"version": 1, "requestId": str(uuid.uuid4()), "messagePurpose": "subscribe",
                                         "messageType": "commandRequest"}, "body": {"eventName": "PlayerMessage"}})
            code, msg = await self.command("vt:bridge on")
            if code != 0:
                log("Hinweis: Das Add-on 'Villager Talk' antwortet nicht (", msg, ") – ist es in der Welt aktiv?")
            await self.command("title @s actionbar §aVillager Talk verbunden – sprich mit einem Villager!")
            while True:
                await asyncio.sleep(10)
                await self.command("vt:bridge on")
        except Exception as e:     # connection closed or failed
            log("Verbindung beendet:", type(e).__name__, e)
        finally:
            reader.cancel()
            self.ws, self.cipher = None, None
            for f in self.pending.values():
                if not f.done():
                    f.set_result({"statusCode": -3, "statusMessage": "closed"})
            log("Minecraft getrennt. Neu verbinden mit /connect.")

    async def _reader(self, ws):
        async for raw in ws:
            if self.cipher and isinstance(raw, (bytes, bytearray)):
                raw = self.cipher[1].update(bytes(raw)).decode("utf-8", "replace")
            try:
                msg = json.loads(raw)
            except ValueError:
                continue
            head, body = msg.get("header", {}), msg.get("body", {})
            purpose = head.get("messagePurpose")
            if purpose in ("commandResponse", "error"):
                if "publicKey" in body:
                    self._last_public_key = body["publicKey"]
                f = self.pending.get(head.get("requestId"))
                if f and not f.done():
                    f.set_result(body)
            elif purpose == "event" and head.get("eventName") == "PlayerMessage":
                if body.get("type") == "chat" and self.on_chat:
                    sender = body.get("sender") or ""
                    if sender and sender != "External":
                        self.on_chat(sender, body.get("message", ""))


# ====================================================================== the conversation loop
def quote(s: str) -> str:
    """Safe as one quoted command argument."""
    s = re.sub(r'["\\\n\r§]', "", s)
    return '"' + s.replace("'", "’") + '"'


class Bridge:
    def __init__(self, args):
        self.args = args
        self.mc = Minecraft(encrypt=args.encrypt)
        self.brain = Brain()
        self.voice = Voice(play=not args.no_audio)
        self.loop = None
        self.busy = asyncio.Lock()
        self.listening_ctx = None

    # ---------------- context from the add-on
    async def context(self, player: str | None):
        if not self.mc.connected:
            if self.args.test:
                return {"ok": True, "player": {"name": player or "Spieler", "holding": "nothing"},
                        "villager": {"id": "test", "type": "villager_v2", "name": "Herbert", "profession": "farmer",
                                     "village": "plains", "baby": False, "style": "villager", "distance": 2},
                        "world": {"time_of_day": 6000, "day": 1, "biome": "plains"}}
            return None
        code, msg = await self.mc.command("vt:context" + (" " + quote(player) if player else ""))
        try:
            return json.loads(msg)
        except ValueError:
            log("Add-on antwortet nicht auf vt:context:", code, msg[:120])
            return None

    def style_of(self, v: dict) -> str:
        return v.get("style") or ("hoch" if v.get("baby") else ["villager", "villager", "tief", "hoch"][fnv1a(v["id"]) % 4])

    # ---------------- events (called from other threads)
    def speech_started(self):
        if self.loop:
            asyncio.run_coroutine_threadsafe(self._listen(), self.loop)

    def heard(self, text: str, lang: str):
        log(f"🎤 ({lang}) {text}")
        if self.loop:
            asyncio.run_coroutine_threadsafe(self.talk(text, None), self.loop)

    def chat(self, sender: str, text: str):
        if text.startswith(("/", "!", ".")):
            return
        log(f"💬 {sender}: {text}")
        asyncio.ensure_future(self.talk(text, sender))

    async def _listen(self):
        if self.busy.locked() or not self.mc.connected:
            return
        ctx = await self.context(None)
        if ctx and ctx.get("ok"):
            self.listening_ctx = ctx
            await self.mc.command(f'vt:state {quote(ctx["villager"]["id"])} listen')

    # ---------------- one exchange
    async def talk(self, text: str, player: str | None):
        async with self.busy:
            ctx = await self.context(player)
            if not ctx or not ctx.get("ok"):
                if ctx and ctx.get("error") == "no_villager" and self.mc.connected:
                    target = quote(player) if player else "@s"
                    await self.mc.command(f"title {target} actionbar §7Kein Villager in der Nähe – geh näher ran.")
                else:
                    log("Kein Villager in der Nähe.")
                return
            v = ctx["villager"]
            vid, pname = v["id"], ctx["player"]["name"]
            if self.mc.connected:
                await self.mc.command(f"vt:state {quote(vid)} think {quote(pname)}")
            t0 = time.time()
            answer = await asyncio.get_running_loop().run_in_executor(None, self.brain.reply, ctx, text)
            log(f"🧠 {v['name']} ({v['profession']}, {time.time() - t0:.1f} s): {answer}")
            style = self.style_of(v)
            samples, sr = await asyncio.get_running_loop().run_in_executor(None, self.voice.synth, answer, style)
            dur = len(samples) / sr
            if self.mc.connected:
                await self.mc.command(f"vt:say {quote(vid)} {quote(answer)} {dur:.2f} false {quote(pname)}")
            await asyncio.get_running_loop().run_in_executor(None, self.voice.play, samples, sr)

    # ---------------- main
    async def run(self):
        import websockets
        self.loop = asyncio.get_running_loop()
        self.mc.on_chat = self.chat
        if not self.args.no_mic:
            try:
                ears = Ears(self.speech_started, self.heard, self.voice, model=self.args.stt_model,
                            device=self.args.mic, ptt=self.args.ptt)
                ears.start()
            except Exception as e:
                log("Mikrofon nicht verfügbar:", e, "– Chat funktioniert trotzdem.")
        if self.args.test_wav:
            await self._inject_wav(self.args.test_wav)
        if self.args.test:
            log("Testmodus ohne Minecraft: schreib etwas und drück Enter (leer = Ende).")
            while True:
                line = await asyncio.get_running_loop().run_in_executor(None, input, "> ")
                if not line.strip():
                    return
                await self.talk(line.strip(), "Spieler")
        async with websockets.serve(self.mc.handler, self.args.host, self.args.port, max_size=2 ** 22,
                                    ping_interval=None):
            log(f"Bereit. In Minecraft eingeben:  /connect localhost:{self.args.port}")
            log("(Minecraft auf einem anderen Gerät: /connect <IP dieses PCs>:%d)" % self.args.port)
            await asyncio.Future()

    async def _inject_wav(self, path):
        from scipy.io import wavfile
        from scipy.signal import resample_poly
        sr, x = wavfile.read(path)
        x = x.astype(np.float32) / (32768.0 if x.dtype == np.int16 else 1.0)
        if x.ndim > 1:
            x = x.mean(axis=1)
        x = resample_poly(x, 16000, sr).astype(np.float32)
        from faster_whisper import WhisperModel
        segs, info = WhisperModel(self.args.stt_model, device="cpu", compute_type="int8").transcribe(x, beam_size=1)
        text = " ".join(s.text.strip() for s in segs)
        log(f"🎤 (Test-WAV, {info.language}) {text}")
        await self.talk(text, None)


def main():
    ap = argparse.ArgumentParser(description="Villager Talk Bridge: mit Minecraft-Villagern sprechen.")
    ap.add_argument("--port", type=int, default=PORT)
    ap.add_argument("--host", default="0.0.0.0", help="0.0.0.0 = auch für andere Geräte im WLAN erreichbar")
    ap.add_argument("--no-mic", action="store_true", help="ohne Mikrofon (nur Chat)")
    ap.add_argument("--ptt", action="store_true", help="Push-to-Talk mit Enter statt automatischer Erkennung")
    ap.add_argument("--mic", default=None, help="Mikrofon-Gerät (Nummer oder Name, siehe --list-devices)")
    ap.add_argument("--list-devices", action="store_true")
    ap.add_argument("--stt-model", default="small", help="Whisper-Modell: base (schnell) / small (Standard) / medium")
    ap.add_argument("--no-audio", action="store_true", help="Antworten nicht abspielen")
    ap.add_argument("--encrypt", action="store_true", help="verschlüsselter Websocket (wenn die Einstellung an bleiben soll)")
    ap.add_argument("--test", action="store_true", help="ohne Minecraft im Terminal testen")
    ap.add_argument("--test-wav", help="eine WAV-Datei als gesprochene Frage verwenden")
    args = ap.parse_args()
    if args.list_devices:
        import sounddevice as sd
        print(sd.query_devices())
        return
    try:
        asyncio.run(Bridge(args).run())
    except KeyboardInterrupt:
        log("Tschüss!")


if __name__ == "__main__":
    main()
