#!/usr/bin/env python3
"""Records every sentence, word, example, number, conversation, drill and sound pair, and writes www/audio-*.json.

The default is a free voice that runs on your computer (no account, no key):
    pip install sherpa-onnx lameenc numpy
    python tools/make_audio.py                 records what's new or changed; the rest comes from audio-cache/

It listens to each clip with a speech recogniser, records it again when the words don't come out right, and lists the
clips to check by ear in audio-cache/check.txt. The first run downloads about 620 MB of models to audio-cache/.

A cloud voice instead (keys as environment variables, never in a file here):
    AZURE_SPEECH_KEY and AZURE_SPEECH_REGION, or GOOGLE_TTS_KEY
    python tools/make_audio.py --sample                         compare voices in samples/index.html
    python tools/make_audio.py --voice fi-FI-NooraNeural --voice2 fi-FI-HarriNeural

If a word still comes out wrong, add a respelling to tools/pronounce.json, e.g. {"dokkarin": "dok karin"}: the word as
the app shows it, then what the voice should read. Only the clips with that word are recorded again.

The recogniser guesses from context, so it can pass a clip that sounds wrong to a person. For one of those, choose the
take yourself in tools/takes.json: the text, then [voice number, steps, speed].
"""
import argparse, base64, hashlib, html, json, os, re, sys, tarfile, time, urllib.error, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WWW, CACHE, SAMPLES = ROOT / "www", ROOT / "audio-cache", ROOT / "samples"
LOCAL = "supertonic"
MODELS = "https://github.com/k2-fsa/sherpa-onnx/releases/download/"
TTS, ASR = "sherpa-onnx-supertonic-3-tts-int8-2026-05-11", "sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8"
VOICES = {
    "azure": ["fi-FI-NooraNeural", "fi-FI-SelmaNeural", "fi-FI-HarriNeural"],
    "google": ["fi-FI-Chirp3-HD-Kore", "fi-FI-Chirp3-HD-Charon"],
}
HARD = ["Illallinen on valmis.", "Tää asunto on liian kallis.", "Mä en tiiä.", "Ootsä nähny ton leffan?", "Tuli, tuuli, tulli.",
        "Kuinka iso vuokravakuus on?", "Hyvää yötä!", "Voitaisko me siirtää palaveri ens viikolle?"]


def clips():
    """{pack: [(clip name, text, other spelling (or spellings) that also counts as right, 1 or 2 for the speaker)]}"""
    d = json.loads((WWW / "data.json").read_text(encoding="utf-8"))
    course = json.loads((WWW / "course.json").read_text(encoding="utf-8"))["ch"]
    p = {}
    for s in d["s"]:
        x = p.setdefault(str(s["lv"]), [])
        x.append((s["id"] + "-s", s["sp"], s["wr"], 1))
        if s["wr"] != s["sp"]:
            x.append((s["id"] + "-w", s["wr"], s["wr"], 1))
    p["w"] = [(f"w{i}", w["w"], w["w"], 1) for i, w in enumerate(d["w"])]
    plain = lambda t: t.replace("*", "")
    p["e"] = [(f"e{i}", plain(w["x"]["sp"]), plain(w["x"]["wr"]), 1) for i, w in enumerate(d["w"]) if "x" in w]
    p["b"] = [(f"b{i}", v["w"], v["w"], 1) for i, v in enumerate(json.loads((WWW / "verbs.json").read_text(encoding="utf-8"))["v"]) if "i" not in v]
    # The YKI tasks: long texts are recorded sentence by sentence (<name>~<n>) and joined with short pauses in main().
    p["y"] = []
    say = lambda name, text, who: p["y"].extend((f"{name}~{i}", t, t, who) for i, t in enumerate(re.split(r"(?<=[.!?])\s+", text.strip())))
    for t in json.loads((WWW / "yki.json").read_text(encoding="utf-8"))["t"]:
        name = "y-" + t["id"]
        if t["k"] == "l":
            p["y"] += [(f"{name}~{i}", s, s, who) for i, (who, s) in enumerate(t["ln"])]
        elif t["k"] in "to":
            say(name, t["model"], 2)
        elif t["k"] == "s":
            [say(f"{name}-{i}", x[2], 2) for i, x in enumerate(t["it"])]
        elif t["k"] == "d":
            [(say(f"{name}-{i}-p", x[0], 1), say(f"{name}-{i}-a", x[3], 2)) for i, x in enumerate(t["it"])]
    p["n"] = []
    for s in json.loads((WWW / "learn.json").read_text(encoding="utf-8"))["n"]:
        for i, x in enumerate(s["i"]):
            num = "#" + re.sub(r"\D", "", x["d"])
            p["n"].append((f"n-{s['id']}-{i}-s", x["sp"], (x["wr"], num), 1))
            if x["wr"] != x["sp"]:
                p["n"].append((f"n-{s['id']}-{i}-w", x["wr"], (x["wr"], num), 1))
    p["d"], p["g"], p["p"] = [], [], []
    course += json.loads((WWW / "learn.json").read_text(encoding="utf-8")).get("g", [])  # grammar topics: only drills
    for c in course:
        for n, l in enumerate(c.get("lines", [])):
            who = 1 if l["w"] == "A" else 2
            p["d"].append((f"d{c['i']}-{n}-s", l["sp"], l["wr"], who))
            if l["wr"] != l["sp"]:
                p["d"].append((f"d{c['i']}-{n}-w", l["wr"], l["wr"], who))
        for n, g in enumerate(c["drills"]):
            full = lambda a: (lambda t: t[0].upper() + t[1:])(g["q"].replace("___", a))
            p["g"].append((f"g{c['i']}-{n}", full(g["a"][0]), full(g["a"][-1]), 1))
        for n, r in enumerate(c["p"]["r"] if "p" in c else []):
            p["p"] += [(f"p{c['i']}-{n}-a", r[0], r[0], 1), (f"p{c['i']}-{n}-b", r[2], r[2], 1)]
    return p


def respell(text, table):
    return re.sub(r"[\wäöåÄÖÅ]+", lambda m: table.get(m[0].lower(), m[0]), text)


def norm(t):
    return re.sub(r"\s+", " ", re.sub(r"[^\wäöå ]", "", t.lower())).strip()


def distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            prev, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, prev + (x != y))
    return row[-1]


class Local:
    """Supertonic 3 (MIT) through sherpa-onnx, checked with NVIDIA Parakeet v3 (CC BY 4.0)."""

    def __init__(self):
        import sherpa_onnx as so
        self.so = so
        a, b = self.model("tts-models/", TTS), self.model("asr-models/", ASR)
        f = lambda n: str(a / n)
        self.tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(num_threads=max(1, (os.cpu_count() or 2) // 2), supertonic=so.OfflineTtsSupertonicModelConfig(
            f("duration_predictor.int8.onnx"), f("text_encoder.int8.onnx"), f("vector_estimator.int8.onnx"), f("vocoder.int8.onnx"), f("tts.json"), f("unicode_indexer.bin"), f("voice.bin")))))
        g = lambda n: str(b / n)
        self.asr = so.OfflineRecognizer.from_transducer(g("encoder.int8.onnx"), g("decoder.int8.onnx"), g("joiner.int8.onnx"), g("tokens.txt"),
                                                        num_threads=max(1, (os.cpu_count() or 2) // 2), model_type="nemo_transducer")

    def model(self, kind, name):
        d = CACHE / name
        if not d.exists():
            print("Downloading", name)
            CACHE.mkdir(exist_ok=True)
            t = CACHE / (name + ".part")
            urllib.request.urlretrieve(MODELS + kind + name + ".tar.bz2", t)
            with tarfile.open(t) as z:
                z.extractall(CACHE, filter="data")
            t.unlink()
        return d

    def take(self, text, sid, steps, speed):
        import numpy as np
        c = self.so.GenerationConfig()
        c.sid, c.num_steps, c.speed, c.extra = sid, steps, speed, {"lang": "fi"}
        a = self.tts.generate(text, c)
        x = np.array(a.samples, dtype=np.float32)
        loud = np.flatnonzero(np.abs(x) > 0.012)
        pad = int(a.sample_rate * 0.08)
        if len(loud):
            x = x[max(0, loud[0] - pad):loud[-1] + pad * 2]
        return x / max(1e-4, float(np.abs(x).max())) * 0.85, a.sample_rate

    def hear(self, x, rate):
        import numpy as np
        quiet = np.zeros(int(rate * 0.4), dtype=np.float32)
        s = self.asr.create_stream()
        s.accept_waveform(rate, np.concatenate([quiet, x, quiet]))
        self.asr.decode_stream(s)
        return norm(s.result.text).translate(str.maketrans("екаотмнрсуив", "ekaotmnrsuiv"))  # it writes some short words in Cyrillic

    def record(self, text, others, who, fixed=None):
        """(mp3, what the recogniser heard, share of letters wrong): the best of several takes."""
        import lameenc
        import numpy as np
        read = text if re.search(r"[.!?]$", text) else text + "."
        digits = {t[1:] for t in others if t.startswith("#")}  # "#20": hearing 20 is right too
        want = [norm(t) for t in others if not t.startswith("#")]
        best = None
        first, second = ((0, 8), (9, 0))[who - 1] if len(want[0].split()) > 1 or who == 2 else (0, 9)
        other = second if who == 1 else first
        takes = [(first, 20, 0.84), (first, 24, 0.76), (first, 16, 0.8), (first, 20, 0.92), (other, 24, 0.8), (other, 20, 0.86)]  # faster ones blur the vowels
        if len(want[0].split()) == 1 and len(want[0]) < 16:  # single words are the hardest, and the sound pairs must be exact
            takes += [(s, n, v) for v, n in ((0.9, 12), (0.8, 16), (1.0, 16)) for s in (0, 9, 3, 5, 8, 4)]
        if fixed:
            takes = [tuple(fixed)]
        for i, (sid, steps, speed) in enumerate(takes):
            x, rate = self.take(text.capitalize() + "!" if i > 5 else read, sid, steps, speed)  # "!" helps short words
            got = self.hear(x, rate)
            solid = got.replace(" ", "")  # the recogniser splits long numbers into words
            bad = 0 if digits and re.sub(r"\D", "", got) in digits else min(distance(w.replace(" ", ""), solid) / max(1, len(w)) for w in want)
            if best is None or bad < best[2]:
                best = (x, got, bad, rate)
            if bad == 0:
                break
        x, got, bad, rate = best
        e = lameenc.Encoder()
        e.set_bit_rate(48)
        e.set_in_sample_rate(rate)
        e.set_out_sample_rate(24000)
        e.set_channels(1)
        e.set_quality(2)
        e.silence()
        return bytes(e.encode((x * 32767).astype(np.int16).tobytes()) + e.flush()), got, bad


def pause(seconds=0.45):
    import lameenc
    e = lameenc.Encoder()
    e.set_bit_rate(48)
    e.set_in_sample_rate(24000)
    e.set_channels(1)
    e.set_quality(2)
    e.silence()
    return bytes(e.encode(bytes(2 * int(24000 * seconds))) + e.flush())


def cloud(voice, text):
    if "Chirp" in voice:
        body = {"input": {"text": text}, "voice": {"languageCode": "fi-FI", "name": voice}, "audioConfig": {"audioEncoding": "MP3"}}
        req = urllib.request.Request("https://texttospeech.googleapis.com/v1/text:synthesize", json.dumps(body).encode(),
                                     {"Content-Type": "application/json", "X-Goog-Api-Key": os.environ["GOOGLE_TTS_KEY"]})
        return base64.b64decode(json.load(urllib.request.urlopen(req, timeout=60))["audioContent"])
    ssml = f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="fi-FI"><voice name="{voice}">{html.escape(text)}</voice></speak>'
    req = urllib.request.Request(f"https://{os.environ['AZURE_SPEECH_REGION']}.tts.speech.microsoft.com/cognitiveservices/v1", ssml.encode(),
                                 {"Content-Type": "application/ssml+xml", "User-Agent": "pohjoiseen", "Ocp-Apim-Subscription-Key": os.environ["AZURE_SPEECH_KEY"],
                                  "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3"})
    return urllib.request.urlopen(req, timeout=60).read()


def cloud_retry(voice, text):
    for wait in (5, 15, 30, 60, None):
        try:
            return cloud(voice, text)
        except urllib.error.HTTPError as e:
            if e.code != 429 and e.code < 500 or wait is None:
                sys.exit(f"{voice}: HTTP {e.code} {e.read()[:300].decode(errors='replace')}")
            time.sleep(wait)  # free plans allow only a few clips a minute


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--sample", action="store_true")
    a.add_argument("--voice", default=LOCAL)
    a.add_argument("--only", help="record just these packs (say, wn) into audio-cache/ and write nothing, to run several at once")
    a.add_argument("--voice2", help="second speaker in conversations (cloud voices)")
    a = a.parse_args()
    table = {k.lower(): v for k, v in json.loads((ROOT / "tools/pronounce.json").read_text(encoding="utf-8")).items()}
    chosen = json.loads((ROOT / "tools/takes.json").read_text(encoding="utf-8"))
    local = None

    def get(voice, text, others, who):
        """(mp3, heard, share wrong), from the cache when this voice already said exactly this."""
        nonlocal local
        read = respell(text, table)
        f = CACHE / "clips" / (hashlib.sha256(f"{voice}|{who if voice == LOCAL else ''}|{read}{chosen.get(text, '') if voice == LOCAL else ''}".encode()).hexdigest()[:32] + ".json")
        if not f.exists():
            if voice == LOCAL:
                local = local or Local()
                mp3, heard, bad = local.record(read, others, who, chosen.get(text))
            else:
                mp3, heard, bad = cloud_retry(voice, read), "", 0
            f.parent.mkdir(parents=True, exist_ok=True)
            f.with_suffix(".part").write_text(json.dumps([base64.b64encode(mp3).decode(), heard, bad]), encoding="utf-8")
            f.with_suffix(".part").replace(f)
        return json.loads(f.read_text(encoding="utf-8"))

    if a.sample:
        voices = [LOCAL] + [v for p, k in (("azure", "AZURE_SPEECH_KEY"), ("google", "GOOGLE_TTS_KEY")) if k in os.environ for v in VOICES[p]]
        rows = "".join(f"<h2>{html.escape(t)}</h2>" + "".join(
            f'<p>{v}<br><audio controls src="data:audio/mpeg;base64,{get(v, t, [t], 1)[0]}"></audio></p>' for v in voices) for t in HARD)
        SAMPLES.mkdir(exist_ok=True)
        (SAMPLES / "index.html").write_text(f'<!DOCTYPE html><meta charset="utf-8"><title>Finnish voices</title>{rows}', encoding="utf-8")
        print("Open samples/index.html")
        return
    packs = {k: v for k, v in clips().items() if not a.only or k in a.only}
    total, n, out, check = sum(map(len, packs.values())), 0, {}, []
    for k, items in packs.items():
        out[k] = {}
        for name, text, other, who in items:
            out[k][name], heard, bad = get(a.voice2 if who == 2 and a.voice2 else a.voice, text, [text, *([other] if isinstance(other, str) else other)], who)
            n += 1
            if bad:
                check.append((bad, name, text, heard))
            if n % 20 == 0 or n == total:
                print(f"{n} of {total}", flush=True)
    if a.only:
        return
    if any("~" in n for n in out.get("y", {})):
        joined = {}
        for n, b in out["y"].items():
            joined.setdefault(n.split("~")[0], []).append(base64.b64decode(b))
        out["y"] = {n: base64.b64encode(pause().join(b)).decode() for n, b in joined.items()}
    for k, v in out.items():  # written only once everything worked, so the app never mixes voices
        (WWW / f"audio-{k}.json").write_text(json.dumps(v, indent=0), encoding="utf-8", newline="\n")
    CACHE.mkdir(exist_ok=True)
    (CACHE / "check.txt").write_text("".join(f"{b:.0%}\t{i}\t{t}\t{h}\n" for b, i, t, h in sorted(check, reverse=True)), encoding="utf-8")
    print(f"Done. {total - len(check)} of {total} were understood letter for letter; the rest are in audio-cache/check.txt.")


if __name__ == "__main__":
    main()
