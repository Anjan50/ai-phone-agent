"""python -m app.cli <command>

  init                 create .env with a fresh secret key and dashboard password
  load [--replace] FILE...  add or update businesses from YAML. One that was changed in the
                       owner app since is kept as it is, unless you add --replace
  prompt SLUG          print the exact prompt the agent uses for a business
  check                show which providers are configured, without calling them
  local [--yes]        set up the free AI and speech on this computer (lists the downloads first)
  voices [TEXT]        make sample WAVs from every configured voice provider (small cost)
"""
import asyncio
import secrets
import sys
from pathlib import Path

from .config import ROOT, get_settings

LOCAL_MODEL = "qwen3:8b"


def init() -> None:
    env = ROOT / ".env"
    if env.exists():
        sys.exit(".env already exists; not touching it.")
    text = (ROOT / ".env.example").read_text(encoding="utf-8")
    text = text.replace("SECRET_KEY=\n", f"SECRET_KEY={secrets.token_urlsafe(48)}\n", 1)
    text = text.replace("ADMIN_PASSWORD=\n", f"ADMIN_PASSWORD={secrets.token_urlsafe(12)}\n", 1)
    text = text.replace("PUBLIC_BASE_URL=https://your-host.example.com", "PUBLIC_BASE_URL=http://localhost:8000")
    text = text.replace("COOKIE_SECURE=true", "COOKIE_SECURE=false").replace("SMS_PROVIDER=twilio", "SMS_PROVIDER=log")
    env.write_text(text, encoding="utf-8")
    print("Created .env for local use. The dashboard password is ADMIN_PASSWORD in that file.")


def load(paths: list[str], replace: bool = False) -> None:
    import yaml
    from pydantic import ValidationError

    from .business import load_business
    from .db import Database
    db = Database(get_settings().database_url)
    db.create_tables()
    for p in paths:
        try:
            b = load_business(db, p, replace)
        except FileNotFoundError:
            sys.exit(f"{p}: no such file")
        except yaml.YAMLError as e:
            sys.exit(f"{p}: not valid YAML: {e}")
        except ValidationError as e:
            sys.exit(f"{p}:\n" + "\n".join(f"  {'.'.join(map(str, x['loc'])) or 'file'}: {x['msg']}"
                                           for x in e.errors()))
        print(f"Kept {b.name} ({b.slug}): it was changed in the owner app. Use --replace to overwrite that."
              if b.edited_at else f"Loaded {b.name} ({b.slug})")


def prompt(slug: str) -> None:
    from .business import render_system_prompt
    from .service import Service
    b = next((x for x in Service(get_settings()).store.businesses() if x.slug == slug), None)
    if not b:
        sys.exit(f"No business called {slug}; load it first.")
    print(render_system_prompt(b))


def check() -> None:
    from .providers import factory
    s = get_settings()
    for name, make in {"LLM": lambda: factory.make_llm(s), "STT": lambda: factory.make_stt(s, []),
                       "TTS": lambda: factory.make_tts(s), "SMS": lambda: factory.make_sms(s)}.items():
        try:
            make()
            print(f"{name}: configured ({getattr(s, name.lower() + '_provider')})")
        except Exception as e:
            print(f"{name}: NOT ready: {e}")
    print(f"Twilio webhooks: {'configured' if s.twilio_auth_token else 'NOT ready: TWILIO_AUTH_TOKEN is not set'}")


def local(yes: bool) -> None:
    """Free assistant on this computer: Ollama runs the model, Whisper and Piper do the speech."""
    import json
    import shutil
    import urllib.request

    from .providers.local_speech import MODELS, VOICES, WHISPER, whisper_folder
    base = "https://huggingface.co"
    files = {WHISPER / n: f"{base}/Systran/faster-whisper-small/resolve/main/{n}"
             for n in ("config.json", "tokenizer.json", "vocabulary.txt", "model.bin")} if not whisper_folder() else {}
    for v in VOICES.values():
        lang, name, quality = v.split("-")
        for ext in (".onnx", ".onnx.json"):
            files[MODELS / (v + ext)] = (f"{base}/rhasspy/piper-voices/resolve/main/"
                                         f"{lang[:2]}/{lang}/{name}/{quality}/{v}{ext}")
    todo = {p: u for p, u in files.items() if not p.exists()}
    print(f"Speech models: {len(todo)} files to download from huggingface.co (about 610 MB if you have none of them)")
    print(f"AI model: {LOCAL_MODEL} from ollama.com (about 5.2 GB), if you don't have it yet")
    if not yes:
        return print("Nothing downloaded. Run again with --yes to go ahead.")
    for p, u in todo.items():
        p.parent.mkdir(parents=True, exist_ok=True)
        part = p.with_name(p.name + ".part")
        with urllib.request.urlopen(u, timeout=60) as r, part.open("wb") as f:
            shutil.copyfileobj(r, f)
        part.replace(p)
        print("got", p.name)

    def ollama(path: str, body: dict) -> None:
        req = urllib.request.Request(get_settings().ollama_url + path, json.dumps(body).encode(),
                                     {"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=3600) as r:
            for line in r:
                if error := json.loads(line).get("error"):
                    sys.exit(f"Ollama: {error}")
    try:
        ollama("/api/pull", {"model": LOCAL_MODEL})
        # Enough for the instructions plus a whole call. Any more spills off an 8 GB graphics card, which is far too slow.
        ollama("/api/create", {"model": "phone-agent-local", "from": LOCAL_MODEL, "parameters": {"num_ctx": 8192}})
    except OSError as e:
        sys.exit(f"Ollama isn't answering ({e}). Install it from https://ollama.com and start it.")
    print("Ready. In .env set LLM_PROVIDER=ollama, LLM_MODEL=phone-agent-local, STT_PROVIDER=whisper, "
          "TTS_PROVIDER=piper, then restart the app.")


async def voices(text: str) -> None:
    import io
    import wave

    import audioop

    from .providers import factory
    out = ROOT / "data" / "voices"
    out.mkdir(parents=True, exist_ok=True)
    samples = {"en": text or "Thank you for calling! We have a queen room Friday at seventy-nine dollars. Shall I book it?",
               "es": "¡Gracias por llamar! Tenemos una habitación el viernes a setenta y nueve dólares. ¿Se la reservo?"}
    for provider in ("elevenlabs", "polly"):
        try:
            tts = factory.make_tts(get_settings(), provider)
            for lang, line in samples.items():
                audio = b"".join([c async for c in tts.stream(line, lang)])
                buf = io.BytesIO()
                with wave.open(buf, "wb") as w:
                    w.setparams((1, 2, 8000, 0, "NONE", ""))
                    w.writeframes(audioop.ulaw2lin(audio, 2))
                path = out / f"{provider}-{lang}.wav"
                path.write_bytes(buf.getvalue())
                print(f"{path.relative_to(ROOT)}  ({len(audio) / 8000:.1f}s, as heard on a phone line)")
        except Exception as e:
            print(f"{provider}: skipped ({e})")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    match sys.argv[1:]:
        case ["init"]:
            init()
        case ["load", *paths] if [p for p in paths if p != "--replace"]:
            load([p for p in paths if p != "--replace"], "--replace" in paths)
        case ["prompt", slug]:
            prompt(slug)
        case ["check"]:
            check()
        case ["local", *flags]:
            local("--yes" in flags)
        case ["voices", *text]:
            asyncio.run(voices(" ".join(text)))
        case _:
            sys.exit(__doc__)


if __name__ == "__main__":
    main()
