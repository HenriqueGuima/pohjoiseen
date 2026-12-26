#!/usr/bin/env python3
"""Records every sentence and word again with a cloud voice, and writes www/audio-*.json.

Compare voices first:   python tools/make_audio.py --sample      then open samples/index.html
Record everything:      python tools/make_audio.py --voice fi-FI-NooraNeural
Only what changed:      run it again; finished clips are kept in audio-cache/.

Keys, as environment variables (never in a file here):
  Azure:   AZURE_SPEECH_KEY and AZURE_SPEECH_REGION (e.g. northeurope)
  Google:  GOOGLE_TTS_KEY (an API key limited to the Cloud Text-to-Speech API)

If a voice says one word wrong, add a respelling to tools/pronounce.json, e.g. {"dokkarin": "dok karin"}, with the word as it
appears in the app on the left and what the voice should read on the right. Only the clips with that word are redone.
"""
import argparse, base64, hashlib, html, json, os, re, sys, time, urllib.error, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WWW, CACHE, SAMPLES = ROOT / "www", ROOT / "audio-cache", ROOT / "samples"
VOICES = {
    "azure": ["fi-FI-NooraNeural", "fi-FI-SelmaNeural", "fi-FI-HarriNeural"],
    "google": ["fi-FI-Chirp3-HD-Kore", "fi-FI-Chirp3-HD-Charon"],
}
# Length contrasts, spoken forms and long compounds: where voices tend to slip.
HARD = ["Mä en tiiä.", "Ootsä nähny ton leffan?", "Tykkäätsä sun uudesta työstä?", "Mä näin eilen tosi mielenkiintosen dokkarin.",
        "Saanks mä käyttää sun puhelinta?", "Tuli, tuuli, tulli.", "Kuinka iso vuokravakuus on?", "Voitaisko me siirtää palaveri ens viikolle?"]


def respell(text, table):
    return re.sub(r"[\wäöåÄÖÅ]+", lambda m: table.get(m[0].lower(), m[0]), text)


def fetch(voice, text):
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


def clip(voice, text):
    """The clip, from the cache when this voice already said exactly this."""
    f = CACHE / (hashlib.sha256(f"{voice}|{text}".encode()).hexdigest()[:32] + ".mp3")
    if not f.exists():
        for wait in (5, 15, 30, 60, None):
            try:
                data = fetch(voice, text)
                break
            except urllib.error.HTTPError as e:
                if e.code != 429 and e.code < 500 or wait is None:
                    sys.exit(f"{voice}: HTTP {e.code} {e.read()[:300].decode(errors='replace')}")
                time.sleep(wait)  # free plans allow only a few clips a minute
        CACHE.mkdir(exist_ok=True)
        f.with_suffix(".part").write_bytes(data)
        f.with_suffix(".part").replace(f)
    return f.read_bytes()


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--sample", action="store_true")
    a.add_argument("--voice")
    a = a.parse_args()
    table = {k.lower(): v for k, v in json.loads((ROOT / "tools/pronounce.json").read_text(encoding="utf-8")).items()}
    if a.sample:
        voices = [v for p, k in (("azure", "AZURE_SPEECH_KEY"), ("google", "GOOGLE_TTS_KEY")) if k in os.environ for v in VOICES[p]]
        if not voices:
            sys.exit("Set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION, or GOOGLE_TTS_KEY, first.")
        rows = "".join(f"<h2>{html.escape(t)}</h2>" + "".join(
            f'<p>{v}<br><audio controls src="data:audio/mpeg;base64,{base64.b64encode(clip(v, respell(t, table))).decode()}"></audio></p>' for v in voices) for t in HARD)
        SAMPLES.mkdir(exist_ok=True)
        (SAMPLES / "index.html").write_text(f'<!DOCTYPE html><meta charset="utf-8"><title>Finnish voices</title>{rows}', encoding="utf-8")
        print("Open samples/index.html")
        return
    if not a.voice:
        sys.exit("Choose a --voice, or use --sample to compare them.")
    d = json.loads((WWW / "data.json").read_text(encoding="utf-8"))
    packs = {}
    for s in d["s"]:
        p = packs.setdefault(str(s["lv"]), [])
        p.append((s["id"] + "-s", s["sp"]))
        if s["wr"] != s["sp"]:
            p.append((s["id"] + "-w", s["wr"]))
    packs["w"] = [(f"w{i}", w["w"]) for i, w in enumerate(d["w"])]
    total, n, out = sum(map(len, packs.values())), 0, {}
    for k, items in packs.items():
        out[k] = {}
        for name, text in items:
            out[k][name] = base64.b64encode(clip(a.voice, respell(text, table))).decode()
            n += 1
            print(f"\r{n} of {total}", end="", flush=True)
    for k, v in out.items():  # written only once everything worked, so the app never mixes voices
        (WWW / f"audio-{k}.json").write_text(json.dumps(v, indent=0), encoding="utf-8", newline="\n")
    print("\nDone. Build a new version to get it on the phone.")


if __name__ == "__main__":
    main()
