"""Generate the stand-in speaker lines (what A and B 'say') with Sarvam Bulbul v3.
These are inputs to the call, not translations. Keys are read from the translator .env.local."""
import base64, json, os, sys, urllib.request
from pathlib import Path
from dotenv import load_dotenv
ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / "backend/translator/.env.local")
KEY = os.environ["SARVAM_API_KEY"]
OUT = ROOT / "video-production/audio/narration"; OUT.mkdir(parents=True, exist_ok=True)
LINES = json.loads((ROOT / "video-production/scripts/narration3.json").read_text())
def tts(text, lang, speaker):
    body = {"text": text, "target_language_code": lang, "model": "bulbul:v3", "speech_sample_rate": 48000}
    if speaker: body["speaker"] = speaker
    req = urllib.request.Request("https://api.sarvam.ai/text-to-speech", data=json.dumps(body).encode(),
        headers={"api-subscription-key": KEY, "content-type": "application/json"})
    try:
        return json.loads(urllib.request.urlopen(req, timeout=60).read())["audios"][0]
    except urllib.error.HTTPError as e:
        print("ERR", e.code, e.read()[:400].decode(), file=sys.stderr); raise
for l in LINES:
    p = OUT / f"{l['id']}.wav"
    p.write_bytes(base64.b64decode(tts(l["text"], l["lang"], l.get("speaker"))))
    print("wrote", p)
