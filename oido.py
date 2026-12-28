# El oído de la llamada de «Mi oficina»: whisper cargado una sola vez, para no pagar la carga del modelo en cada frase.
# Lo lanza llamada.mjs con el Python que ya trae whisper. Protocolo: una línea JSON por pedido en stdin, una línea JSON por respuesta en stdout.
#   pedido:    {"id": "...", "wav": "/ruta/absoluta.wav"}      (WAV de 16 kHz, mono, 16 bits: lo deja así ffmpeg)
#              con "largo": true va un audio entero del chat: usa las marcas de tiempo para no cortar palabras cada 30 segundos
#   respuesta: {"id": "...", "texto": "...", "ms": 850, "seg": 6.1}    o    {"id": "...", "error": "..."}
# El texto que sale es un dato: acá no se ejecuta nada con él. El archivo lo borra quien lo creó.
import argparse, gc, json, sys, time, wave
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument("--modelo", default="small", choices=["base", "small"])   # nada más grande: large-v3-turbo ocupa varios GB y puede dejar al computador sin disco
ap.add_argument("--aparato", default="auto")   # auto | cpu | mps
A = ap.parse_args()

import torch, whisper

def dime(o):
    sys.stdout.write(json.dumps(o, ensure_ascii=False) + "\n"); sys.stdout.flush()

# Palabras de la casa: ayudan a que escriba bien los nombres propios. Agrega las tuyas con OFICINA_PISTA (tu nombre, tu marca, tus clientes).
import os
PISTA = ("Conversación en español entre una persona y su agente. Mi oficina, reel, reels, carrusel, historias, guion, gancho, "
         "Instagram, WhatsApp, Revisor, Productor, Conector, Radar, Contador, Archivero. " + os.environ.get("OFICINA_PISTA", "")[:400]).strip()
# Lo que whisper inventa cuando solo hay ruido o silencio.
INVENTOS = ("amara.org", "subtítulos", "subtitulos", "gracias por ver", "suscríbete", "suscribete", "hasta la próxima", "nos vemos en el próximo")

def carga():
    orden = ["mps", "cpu"] if A.aparato == "auto" else [A.aparato]
    for ap_ in orden:
        if ap_ == "mps" and not torch.backends.mps.is_available():
            continue
        try:
            m = whisper.load_model(A.modelo, device=ap_)
            if ap_ == "mps":   # pesos a media precisión (la mitad de memoria); las normalizaciones se quedan en precisión completa
                m.half()
                for capa in m.modules():
                    if isinstance(capa, torch.nn.LayerNorm):
                        capa.float()
            m.transcribe(np.zeros(16000, dtype=np.float32), language="es", temperature=0.0, fp16=(ap_ != "cpu"), without_timestamps=True, verbose=None)   # una pasada en vacío: la primera frase real ya sale rápida
            return m, ap_
        except Exception as e:   # si la tarjeta gráfica no puede, sigue con el procesador
            sys.stderr.write(f"[oido] {ap_} no sirvió: {type(e).__name__}: {e}\n")
    raise SystemExit("[oido] no pude cargar whisper")

def limpia(texto, seguro=0.0):
    texto = texto.strip(); bajo = texto.lower()
    if bajo.strip(" .!¡") in ("gracias", "muchas gracias") and seguro < -0.3:   # lo típico que inventa con puro ruido; dicho de verdad sale con más seguridad
        return ""
    if not any(c.isalnum() for c in texto):   # solo puntos o signos: no oyó palabras
        return ""
    if len(bajo.split()) <= 8 and any(x in bajo for x in INVENTOS):
        return ""
    if PISTA[:30].lower() in bajo:   # a veces repite la pista cuando no oye nada
        return ""
    return texto

def oye(m, ap_, audio, largo=False):
    if len(audio) < 16000 * 0.2 or float(np.sqrt(np.mean(audio * audio))) < 0.0015:   # casi silencio: ni se intenta
        return ""
    r = m.transcribe(audio, language="es", task="transcribe", temperature=0.0, condition_on_previous_text=False,
                     initial_prompt=PISTA, fp16=(ap_ != "cpu"), without_timestamps=not largo, verbose=None)
    buenos = [s for s in r.get("segments", []) if not (s.get("no_speech_prob", 0) > 0.6 and s.get("avg_logprob", 0) < -1.0) and s.get("compression_ratio", 0) <= 2.4]
    return limpia(" ".join(s["text"].strip() for s in buenos), min([s.get("avg_logprob", 0) for s in buenos] or [0.0]))

def suelta():   # la tarjeta gráfica guarda memoria «por si acaso»: se devuelve después de cada frase para que el proceso no engorde
    gc.collect()
    if AP == "mps":
        torch.mps.empty_cache()

t0 = time.time()
M, AP = carga()
suelta()
dime({"listo": True, "modelo": A.modelo, "aparato": AP, "carga_ms": round((time.time() - t0) * 1000)})

for linea in sys.stdin:
    linea = linea.strip()
    if not linea:
        continue
    p = {}
    try:
        p = json.loads(linea)
        t = time.time()
        with wave.open(p["wav"], "rb") as w:
            if w.getframerate() != 16000 or w.getnchannels() != 1 or w.getsampwidth() != 2:
                raise ValueError("el audio no viene en 16 kHz mono")
            n = w.getnframes()
            audio = np.frombuffer(w.readframes(n), dtype=np.int16).astype(np.float32) / 32768.0
        dime({"id": p.get("id"), "texto": oye(M, AP, audio, p.get("largo") is True), "ms": round((time.time() - t) * 1000), "seg": round(n / 16000, 2)})
        suelta()
    except Exception as e:
        dime({"id": p.get("id"), "error": f"{type(e).__name__}: {e}"})
