# La voz de la llamada de «Mi oficina»: Kokoro cargado una sola vez. Lo lanza llamada.mjs con el Python que indiques en OFICINA_PY_KOKORO
# (un entorno con kokoro y soundfile instalados). No abre ninguna puerta: habla por stdin y stdout, una línea JSON por pedido.
#   pedido:    {"id": "...", "texto": "...", "wav": "/ruta/absoluta.wav"}
#   respuesta: {"id": "...", "ms": 420, "seg": 3.1}    o    {"id": "...", "error": "..."}
# Nunca baja nada de internet (HF_HUB_OFFLINE): si el modelo no está en este computador, avisa y termina, y la llamada usa otra voz.
import json, os, sys, time
os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("PYTORCH_ENABLE_MPS_FALLBACK", "1")

def dime(o):
    sys.stdout.write(json.dumps(o, ensure_ascii=False) + "\n"); sys.stdout.flush()

VOZ = sys.argv[1] if len(sys.argv) > 1 else "ef_dora"
REPO = "hexgrad/Kokoro-82M"
try:
    t0 = time.time()
    import soundfile as sf, torch
    from kokoro import KModel, KPipeline
    aparato = "cpu"
    if torch.backends.mps.is_available():
        try:
            torch.zeros(1, device="mps"); aparato = "mps"
        except Exception:
            pass
    modelo = KModel(repo_id=REPO).to(aparato).eval()
    tubo = KPipeline(lang_code="e", model=modelo, repo_id=REPO)
    tubo.load_voice(VOZ)
    list(tubo("Hola.", voice=VOZ))   # una pasada en vacío
except Exception as e:
    dime({"listo": False, "error": f"{type(e).__name__}: {str(e)[:300]}"})
    sys.exit(3)
dime({"listo": True, "voz": VOZ, "aparato": aparato, "carga_ms": round((time.time() - t0) * 1000)})

for linea in sys.stdin:
    linea = linea.strip()
    if not linea:
        continue
    p = {}
    try:
        p = json.loads(linea)
        t = time.time()
        partes = [c.audio for c in tubo(str(p["texto"])[:600], voice=VOZ) if c.audio is not None]
        audio = torch.cat(partes).cpu().numpy()
        sf.write(p["wav"], audio, 24000, format="WAV", subtype="PCM_16")
        dime({"id": p.get("id"), "ms": round((time.time() - t) * 1000), "seg": round(len(audio) / 24000, 2)})
    except Exception as e:
        dime({"id": p.get("id"), "error": f"{type(e).__name__}: {str(e)[:300]}"})
