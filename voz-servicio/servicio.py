# El oído de la oficina, en su propio contenedor: recibe el audio de UNA frase, devuelve el texto y no guarda nada.
# El audio vive solo en memoria, nunca toca el disco, y en los registros van tiempos: nunca el texto ni el audio. Solo la biblioteca estándar.
#   GET  /salud    «bien», sin clave y sin decir nada más
#   POST /prende   carga lo necesario (la oficina lo llama al empezar la llamada). Responde cuando está listo
#   POST /oye      WAV de 16 kHz, mono, 16 bits, hasta 30 segundos → {"texto", "ms", "seg"}
# Las dos últimas piden la clave de la oficina: Authorization: Bearer <VOZ_CLAVE>.
#   VOZ_CLAVE       obligatoria, 24 caracteres o más. La misma va en la oficina (OFICINA_VOZ_CLAVE)
#   VOZ_MOTOR       «whisper»: el modelo corre acá, en un proceso aparte que se apaga solo tras VOZ_REPOSO segundos sin uso (600)
#                   «api»: se lo pide a un servicio compatible con /v1/audio/transcriptions (VOZ_API_URL, VOZ_API_CLAVE, VOZ_API_MODELO). El audio sale hacia ese servicio
#   VOZ_MODELO      small o base (whisper) · VOZ_HILOS  hilos de procesador (4) · VOZ_PISTA  nombres propios que ayudan a escribir bien
#   PORT            el puerto (8080) · VOZ_ESCUCHA  dónde escucha (por defecto solo 127.0.0.1; en el contenedor, «::», la red interna)
import array, hmac, http.client, io, json, math, os, secrets, socket, ssl, struct, subprocess, sys, threading, time, wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

E = os.environ.get
MODELO = E("VOZ_MODELO", "small") if E("VOZ_MODELO", "small") in ("base", "small") else "small"
HILOS, REPOSO, PISTA = int(E("VOZ_HILOS", "4")), min(3600.0, max(1.0, float(E("VOZ_REPOSO", "600")))), E("VOZ_PISTA", "Conversación en español de Chile.")[:600]
MAX_BYTES, MAX_SEG, CARGA, FRASE = 1_100_000, 30.5, 90, 25   # 30 segundos de WAV pesan 960 KB
# Lo que estos modelos inventan cuando solo hay ruido o silencio.
INVENTOS = ("amara.org", "subtítulos", "subtitulos", "gracias por ver", "suscríbete", "suscribete", "hasta la próxima", "nos vemos en el próximo")


class Falla(Exception):
    def __init__(self, codigo, texto, cobra=False):   # cobra: el audio ya había salido hacia el proveedor, que pudo cobrarlo
        super().__init__(texto); self.codigo = codigo; self.cobra = cobra


def limpia(texto, seguro=None):
    texto = " ".join(str(texto).split()); bajo = texto.lower()
    if not any(c.isalnum() for c in texto): return ""
    if bajo.strip(" .!¡") in ("gracias", "muchas gracias") and seguro is not None and seguro < -0.3: return ""
    if len(bajo.split()) <= 8 and any(x in bajo for x in INVENTOS): return ""
    if len(PISTA) >= 20 and PISTA[:30].lower() in bajo: return ""   # a veces repite la pista cuando no oye nada
    return texto


def mide(b):   # comprueba el WAV y devuelve (muestras, segundos, volumen)
    try:
        with wave.open(io.BytesIO(b), "rb") as w:
            if (w.getframerate(), w.getnchannels(), w.getsampwidth(), w.getcomptype()) != (16000, 1, 2, "NONE"): raise ValueError
            crudo = w.readframes(int(16000 * MAX_SEG) + 1)
    except Exception: raise Falla(415, "Va en WAV de 16 kHz, mono, 16 bits")
    crudo = crudo[:len(crudo) // 2 * 2]; seg = len(crudo) / 32000
    if seg > MAX_SEG: raise Falla(413, "Frase muy larga")
    m = array.array("h"); m.frombytes(crudo); m = m[::8]
    return crudo, seg, math.sqrt(sum(x * x for x in m) / len(m)) / 32768 if m else 0.0


# ---------- el modelo, en un proceso aparte: así su memoria se devuelve entera cuando se apaga
def obrero():
    salida = os.fdopen(os.dup(1), "w"); os.dup2(2, 1)   # si una biblioteca imprime algo, no se mezcla con las respuestas
    def dime(o): salida.write(json.dumps(o) + "\n"); salida.flush()
    import numpy as np
    try:
        from faster_whisper import WhisperModel
        m = WhisperModel(MODELO, device="cpu", compute_type="int8", cpu_threads=HILOS, local_files_only=True)
        def oye(x):
            S = list(m.transcribe(x, language="es", beam_size=1, temperature=0.0, condition_on_previous_text=False, initial_prompt=PISTA, without_timestamps=True)[0])
            return [(s.text, s.no_speech_prob, s.avg_logprob, s.compression_ratio) for s in S]
    except ImportError:   # en un computador con el whisper de OpenAI ya instalado (las pruebas)
        import torch, whisper
        if not os.path.exists(os.path.expanduser(f"~/.cache/whisper/{MODELO}.pt")): raise SystemExit("falta el modelo: acá no se baja nada")
        torch.set_num_threads(HILOS); m = whisper.load_model(MODELO, device="cpu")
        def oye(x):
            r = m.transcribe(x, language="es", temperature=0.0, condition_on_previous_text=False, initial_prompt=PISTA, fp16=False, without_timestamps=True, verbose=None)
            return [(s["text"], s["no_speech_prob"], s["avg_logprob"], s["compression_ratio"]) for s in r["segments"]]
    oye(np.zeros(16000, dtype=np.float32)); dime({"listo": True}); entra = sys.stdin.buffer
    while True:
        cab = entra.read(4)
        if len(cab) < 4: return
        x = np.frombuffer(entra.read(struct.unpack(">I", cab)[0]), dtype=np.int16).astype(np.float32) / 32768.0
        try:
            S = [s for s in oye(x) if not (s[1] > 0.6 and s[2] < -1.0) and s[3] <= 2.4]
            dime({"texto": " ".join(s[0].strip() for s in S), "seguro": min([s[2] for s in S] or [0.0])})
        except Exception as e: dime({"error": type(e).__name__})


class Whisper:
    def __init__(self):
        self.p = None; self.uso = time.monotonic(); self.turno = threading.Lock(); self.esperan = threading.BoundedSemaphore(4)
        threading.Thread(target=self.vigila, daemon=True).start()
    def vigila(self):
        while True:
            time.sleep(min(5, max(0.2, REPOSO / 5)))
            if self.p and time.monotonic() - self.uso > REPOSO and self.turno.acquire(blocking=False):
                try: self.suelta("sin uso")
                finally: self.turno.release()
    def suelta(self, por):
        p, self.p = self.p, None
        if p: p.kill(); p.wait(); p.stdin.close(); p.stdout.close(); print(f"modelo apagado: {por}", flush=True)
    def linea(self, plazo):   # una respuesta del proceso; si no llega a tiempo, se mata
        r = []; h = threading.Thread(target=lambda p: r.append(p.stdout.readline()), args=(self.p,), daemon=True); h.start(); h.join(plazo)
        if not r or not r[0]: self.suelta("no respondió"); raise Falla(503, "El oído no respondió")
        return json.loads(r[0])
    def toma(self):
        if not self.esperan.acquire(blocking=False): raise Falla(503, "El oído está ocupado")
        self.turno.acquire()
    def deja(self): self.uso = time.monotonic(); self.turno.release(); self.esperan.release()
    def carga(self):
        if self.p and self.p.poll() is None: return
        if self.p: self.suelta("se cayó")
        t = time.monotonic(); limpio = {k: v for k, v in os.environ.items() if not k.endswith("CLAVE")}
        self.p = subprocess.Popen([sys.executable, os.path.abspath(__file__), "--obrero"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=limpio)
        self.linea(CARGA); print(f"modelo listo en {time.monotonic() - t:.1f} s", flush=True)
    def prende(self):
        self.toma()
        try: self.carga()
        finally: self.deja()
    def oye(self, crudo, wav):
        self.toma()
        try:
            self.carga()
            try: self.p.stdin.write(struct.pack(">I", len(crudo)) + crudo); self.p.stdin.flush()
            except OSError: self.suelta("se cayó"); raise Falla(503, "El oído se cayó")
            r = self.linea(FRASE)
            if "error" in r: raise Falla(503, "El oído falló")
            return limpia(r["texto"], r["seguro"])
        finally: self.deja()


# ---------- un servicio de transcripción por minuto. Una conexión abierta por hilo de trabajo ahorra el saludo de HTTPS en cada frase
class Api:
    def __init__(self):
        u = urlsplit(E("VOZ_API_URL", "")); local = u.hostname in ("127.0.0.1", "localhost"); self.clave, self.modelo = E("VOZ_API_CLAVE", ""), E("VOZ_API_MODELO", "")
        if u.scheme != "https" and not (u.scheme == "http" and local) or u.username or u.query: raise SystemExit("No parto: VOZ_API_URL va completa y con https.")
        if not self.clave or not self.modelo: raise SystemExit("No parto: faltan VOZ_API_CLAVE o VOZ_API_MODELO.")
        self.u = u; self.libres = []; self.cerrojo = threading.Lock(); self.cupo = threading.BoundedSemaphore(4)
    def abre(self):
        return http.client.HTTPSConnection(self.u.hostname, self.u.port, timeout=12, context=ssl.create_default_context()) if self.u.scheme == "https" else http.client.HTTPConnection(self.u.hostname, self.u.port, timeout=12)
    def prende(self): pass
    def oye(self, crudo, wav):
        if not self.cupo.acquire(blocking=False): raise Falla(503, "El oído está ocupado")
        try:
            lim = secrets.token_hex(16); campos = {"model": self.modelo, "language": "es", "response_format": "json", "temperature": "0", "prompt": PISTA}
            cuerpo = b"".join(f'--{lim}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in campos.items()) + f'--{lim}\r\nContent-Disposition: form-data; name="file"; filename="frase.wav"\r\nContent-Type: audio/wav\r\n\r\n'.encode() + wav + f"\r\n--{lim}--\r\n".encode()
            with self.cerrojo: vieja = self.libres.pop() if self.libres else None
            salio = False
            for c in ([vieja] if vieja else []) + [self.abre()]:
                try:
                    c.connect() if c.sock is None else None; salio = True
                    c.request("POST", self.u.path, cuerpo, {"Authorization": f"Bearer {self.clave}", "Content-Type": f"multipart/form-data; boundary={lim}"}); r = c.getresponse(); b = r.read(262144)
                except socket.timeout: c.close(); raise Falla(503, "El servicio de transcripción no respondió", True)
                except (OSError, http.client.HTTPException): c.close(); continue   # una conexión guardada que ya se cerró: se prueba con una nueva
                if r.status != 200: c.close(); print(f"el servicio de transcripción respondió {r.status}", flush=True); raise Falla(503, "El servicio de transcripción falló", True)   # no se siguen redirecciones: la clave no viaja a otra parte
                with self.cerrojo: self.libres.append(c)
                try: return limpia(json.loads(b)["text"])
                except (ValueError, KeyError, TypeError): raise Falla(503, "El servicio de transcripción respondió algo raro", True)
            raise Falla(503, "No llego al servicio de transcripción", salio)
        finally: self.cupo.release()


class Pedido(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"; timeout = 30; server_version = "oido"; sys_version = ""
    def log_message(self, *a): pass
    def manda(self, codigo, o):
        b = o.encode() if isinstance(o, str) else json.dumps(o, ensure_ascii=False).encode()
        if codigo >= 400: self.close_connection = True
        self.send_response(codigo); self.send_header("Content-Type", "text/plain; charset=utf-8" if isinstance(o, str) else "application/json; charset=utf-8"); self.send_header("Content-Length", str(len(b))); self.send_header("Cache-Control", "no-store")
        if self.close_connection: self.send_header("Connection", "close")
        self.end_headers(); self.wfile.write(b)
    def do_GET(self): self.manda(200, "bien") if self.path == "/salud" else self.manda(404, {"error": "No"})
    def do_POST(self):
        try:
            if not hmac.compare_digest(self.headers.get("Authorization", "").encode(), f"Bearer {CLAVE}".encode()): time.sleep(0.3); raise Falla(401, "Falta la clave")
            if self.path not in ("/prende", "/oye"): raise Falla(404, "No")
            n = self.headers.get("Content-Length", "")
            if not n.isdigit(): raise Falla(411, "Falta el tamaño")
            if int(n) > MAX_BYTES: raise Falla(413, "Frase muy larga")
            b = self.rfile.read(int(n)); t = time.monotonic()
            if len(b) != int(n): raise Falla(400, "Se cortó el audio")
            if self.path == "/prende": MOTOR.prende(); return self.manda(200, {"listo": True, "ms": round((time.monotonic() - t) * 1000)})
            crudo, seg, volumen = mide(b)
            texto = MOTOR.oye(crudo, b) if seg >= 0.2 and volumen >= 0.0015 else ""   # casi silencio: ni se intenta
            ms = round((time.monotonic() - t) * 1000); print(f"frase de {seg:.1f} s en {ms} ms", flush=True); self.manda(200, {"texto": texto, "ms": ms, "seg": round(seg, 2)})
        except Falla as e: self.manda(e.codigo, {"error": str(e), "cobra": e.cobra})
        except OSError: self.close_connection = True
        except Exception as e: print(f"error: {type(e).__name__}", flush=True); self.manda(500, {"error": "Algo falló"})


class Servidor(ThreadingHTTPServer):
    daemon_threads = True; request_queue_size = 16
    def server_bind(self):
        if self.address_family == socket.AF_INET6: self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)   # la red interna de Railway usa IPv6 y, en los ambientes nuevos, también IPv4
        super().server_bind()


if __name__ == "__main__":
    if "--obrero" in sys.argv: obrero(); sys.exit(0)
    import signal
    CLAVE = E("VOZ_CLAVE", "").strip()
    if len(CLAVE) < 24: raise SystemExit("No parto: falta VOZ_CLAVE, de 24 caracteres o más.")
    if E("VOZ_MOTOR", "") not in ("whisper", "api"): raise SystemExit("No parto: VOZ_MOTOR va en «whisper» o «api».")
    MOTOR = Whisper() if E("VOZ_MOTOR") == "whisper" else Api(); donde = E("VOZ_ESCUCHA", "127.0.0.1")
    Servidor.address_family = socket.AF_INET6 if ":" in donde else socket.AF_INET; s = Servidor((donde, int(E("PORT", "8080"))), Pedido)
    def chao(*_):
        if isinstance(MOTOR, Whisper) and MOTOR.p: MOTOR.p.kill()
        os._exit(0)
    signal.signal(signal.SIGTERM, chao); signal.signal(signal.SIGINT, chao)
    print(f"oído ({E('VOZ_MOTOR')}) en el puerto {s.server_address[1]}", flush=True); s.serve_forever()
