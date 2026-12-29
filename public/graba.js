// Grabar y subir desde el navegador: la voz o el video con la cámara (MediaRecorder) y archivos sueltos. Lo usan Hoy (Studio Quick Launch) y Studio (grabar con el guion en pantalla).
// Todo va a tu computador por el mismo PUT /api/subir de /subir.html, en pedazos y en orden. Nada se publica ni se envía: «Recibido» es que llegó al computador.
// Modo Grabar (ejemplo): no pide micrófono ni cámara y no sube nada.
export const PEDAZO = 16 * 1024 * 1024, TOPE = 1200 * 1024 * 1024;   // el tope de verdad lo pone subidas.mjs; si es menor, su mensaje es el que se muestra
export const mb = (n) => n < 104858 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace('.', ',')} MB`, mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const nuevoId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
export const nombreDe = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'grabacion';

// Sube en pedazos y en orden. extra: lo que acompaña cada pedazo (para qué tarjeta o de qué envío es). La función que devuelve se puede llamar de nuevo: sigue desde donde quedó.
// ruta: /api/subir (Hoy y Studio) o /api/adjuntos (los archivos del chat, que van a otra carpeta).
// op: { id, desde } para seguir una subida de antes · sinRendirse: sin señal espera y sigue sola · alEstado('corte' | 'bien')
// El pedazo se ajusta a la señal: parte en 2 MB, crece hasta 16 si va rápido y se achica con cada corte. Tras un corte se le pregunta al servidor cuánto alcanzó a recibir.
const CHICO = 512 * 1024, QUIETA = 40000, VUELVE = 6000;   // QUIETA: sin avanzar ese rato, se corta y se pide de nuevo; al volver a la página o a la red, basta con VUELVE
export function subida(cuerpo, nombre, extra, alAvance, ruta = '/api/subir', op = {}) {
  const t = { id: op.id ?? nuevoId(), desde: op.desde ?? 0 }; let paso = 2 * 1024 * 1024, viva = null, cortada = false;
  const pedazo = () => new Promise((ok, mal) => {
    const x = new XMLHttpRequest(), fin = Math.min(t.desde + paso, cuerpo.size), q = new URLSearchParams({ id: t.id, total: cuerpo.size, desde: t.desde, ...(extra ?? {}) }), t0 = Date.now(), largo = fin - t.desde; let ult = t0;
    const mira = () => { if (Date.now() - ult > VUELVE) x.abort(); }, vuelve = () => { if (!document.hidden) mira(); }, tic = setInterval(() => { if (Date.now() - ult > QUIETA) x.abort(); }, 3000), sale = (f) => (v) => { clearInterval(tic); removeEventListener('online', mira); document.removeEventListener('visibilitychange', vuelve); viva = null; f(v); }, bien = sale(ok), corte = sale(() => mal(new Error('señal')));
    addEventListener('online', mira); document.addEventListener('visibilitychange', vuelve); viva = x; x.open('PUT', `${ruta}?${q}`); x.setRequestHeader('Content-Type', 'application/octet-stream'); x.setRequestHeader('X-Nombre-Archivo', encodeURIComponent(String(nombre).toWellFormed()));
    x.upload.onprogress = (e) => { ult = Date.now(); alAvance?.(t.desde + e.loaded, cuerpo.size); }; x.onload = () => { let d = {}; try { d = JSON.parse(x.responseText); } catch {} if (x.status === 200 && largo === paso && Date.now() - t0 < 3000) paso = Math.min(PEDAZO, paso * 2); bien({ codigo: x.status, d }); }; x.onerror = x.onabort = corte; x.send(cuerpo.slice(t.desde, fin));
  });
  const espera = (ms) => new Promise((ok) => { const f = () => { clearTimeout(r); removeEventListener('online', f); document.removeEventListener('visibilitychange', f); ok(); }, r = setTimeout(f, ms); addEventListener('online', f); document.addEventListener('visibilitychange', f); });
  const sube = async () => {
    for (let fallos = 0; ;) {
      if (cortada) throw new Error('Cancelada.'); let r = null; try { r = await pedazo(); } catch {}
      if (cortada) throw new Error('Cancelada.');
      if (!r || (r.codigo >= 500 && r.codigo !== 507)) {   // sin señal, o el servidor reiniciándose
        fallos++; paso = Math.max(CHICO, paso / 2); op.alEstado?.('corte'); if (!op.sinRendirse && fallos > 4) throw new Error('Se cortó la señal. Lo que ya subió no se pierde.'); await espera(Math.min(15000, 1000 * 2 ** Math.min(fallos, 4)));
        if (ruta === '/api/subir') try { const y = await (await fetch(`${ruta}?id=${t.id}`, { cache: 'no-store', signal: AbortSignal.timeout(10000) })).json(); if (Number.isSafeInteger(y.desde) && y.desde < cuerpo.size) { t.desde = y.desde; alAvance?.(t.desde, cuerpo.size); } } catch {} continue;
      }
      if (r.codigo === 401) throw new Error('Se venció tu clave. Entra de nuevo en otra pestaña y toca Reintentar.');
      if (r.codigo === 409 && Number.isSafeInteger(r.d.desde)) { t.desde = r.d.desde; if (++fallos > 8) throw new Error('No calzan los pedazos.'); continue; }
      if (r.codigo !== 200) throw new Error(r.d.error || `No se pudo (${r.codigo}).`);
      fallos = 0; op.alEstado?.('bien'); if (r.d.listo) return r.d; t.desde = r.d.desde;
    }
  };
  sube.corta = () => { cortada = true; viva?.abort(); }; return sube;
}

// Ajustes de la cámara (para grabar de noche, por ejemplo): brillo, contraste,
// cámara frontal o trasera y espejo de la vista previa. Se guardan en este navegador (localStorage) y valen también para el lector con cámara.
// Forma: vertical u horizontal, y en el computador qué cámara (lente) y qué micrófono (mic).
// Sin elegir: vertical en el teléfono, horizontal en el computador. El archivo sale siempre de 1080×1920 o 1920×1080: se recorta el centro de lo que entregue la cámara, sin estirar.
const CLAVE = 'oficina.camara', BASE = { brillo: 100, contraste: 100, camara: 'user', espejo: true, forma: null, lente: '', mic: '', amplio: false }; let memoria = null;
export const ajustesCamara = () => { try { return { ...BASE, ...memoria, ...JSON.parse(localStorage.getItem(CLAVE) || '{}') }; } catch { return { ...BASE, ...memoria }; } };
const guardaAjustes = (A) => { memoria = Object.fromEntries(Object.keys(BASE).map((k) => [k, A[k]])); try { localStorage.setItem(CLAVE, JSON.stringify(memoria)); } catch {} };
export const esTelefono = () => matchMedia('(pointer: coarse)').matches;   // el puntero principal es el dedo
export const formaDe = (A = ajustesCamara()) => (['vertical', 'horizontal'].includes(A.forma) ? A.forma : esTelefono() ? 'vertical' : 'horizontal');
const MEDIDA = { vertical: [1080, 1920], horizontal: [1920, 1080] };
// Se pide siempre 1920×1080, también para grabar vertical: es como lee el sensor, y con el teléfono parado llega girado, de 1080×1920. Pedirle 1080×1920 a un iPhone recorta:
// WebKit compara contra los formatos del sensor, que son horizontales, descarta el de 1920×1080 por bajo y saca el vertical de uno más grande (RealtimeVideoCaptureSource.cpp, bestSupportedSizeFrameRateAndZoom).
const tamano = () => { const [w, a] = MEDIDA.horizontal; return { width: { ideal: w }, height: { ideal: a } }; };
const pideVideo = (A, modo = 'ideal') => ({ ...tamano(), ...(esTelefono() ? { facingMode: { [modo]: A.camara } } : A.lente ? { deviceId: { [modo]: A.lente } } : {}) });
// La misma petición para «Grabar audio», «Grabar video» y las notas de voz. Con echoCancellation, el iPhone usa su entrada de voz, que nivela el volumen; sin ella entrega el micrófono en crudo:
// WebKit abre otra unidad de audio (CoreAudioCaptureUnit.cpp) y no tiene aparte la ganancia automática. Medido: −46 LUFS en crudo contra −24 con ella.
const pideVoz = (A, modo = 'ideal') => ({ echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(!esTelefono() && A.mic ? { deviceId: { [modo]: A.mic } } : {}) });

// El lienzo: la cámara se dibuja con el brillo y el contraste y se graba el lienzo (captureStream) junto con el micrófono, así el archivo sale con el ajuste.
// Pinta con el filtro del canvas 2D; donde no existe (Safari viejo), con WebGL. Si la cámara ofrece brillo de verdad (exposureCompensation o brightness), el brillo va por ahí.
const filtro2d = (() => { let r; return () => { if (r !== undefined) return r; try { const x = document.createElement('canvas').getContext('2d'); x.filter = 'brightness(1.5)'; r = x.filter === 'brightness(1.5)'; } catch { r = false; } return r; }; })();
function pintor2d(c) {
  const x = c.getContext('2d', { alpha: false });
  return (v, br, co, f) => { x.filter = br === 1 && co === 1 ? 'none' : `brightness(${br}) contrast(${co})`; x.drawImage(v, f.sx, f.sy, f.sw, f.sh, 0, 0, c.width, c.height); };
}
function pintorGL(c) {
  const gl = c.getContext('webgl', { alpha: false, preserveDrawingBuffer: true }); if (!gl) return null;
  const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); return o; }, pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p; uniform vec4 r; varying vec2 t; void main() { t = r.xy + (p * vec2(.5, -.5) + .5) * r.zw; gl_Position = vec4(p, 0., 1.); }'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, 'precision mediump float; varying vec2 t; uniform sampler2D v; uniform float b, k; void main() { vec3 c = texture2D(v, t).rgb * b; gl_FragColor = vec4(clamp((c - .5) * k + .5, 0., 1.), 1.); }'));
  gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null; gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const pa = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(pa); gl.vertexAttribPointer(pa, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const u = (n) => gl.getUniformLocation(pr, n), ur = u('r'), ub = u('b'), uk = u('k');
  return (v, br, co, f) => { gl.viewport(0, 0, c.width, c.height); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v); gl.uniform4f(ur, f.sx / v.videoWidth, f.sy / v.videoHeight, f.sw / v.videoWidth, f.sh / v.videoHeight); gl.uniform1f(ub, br); gl.uniform1f(uk, co); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
}
function lienzoDeCamara(cam, A) {
  if (!HTMLCanvasElement.prototype.captureStream) return null;
  const fuente = document.createElement('video'); fuente.muted = true; fuente.playsInline = true; fuente.setAttribute('playsinline', '');
  const c = document.createElement('canvas'); let suelto = false, pinta = null, raf = 0, hw = null, vt = cam.getVideoTracks()[0], salida = null;
  // el brillo de la cámara misma, si lo ofrece (Chrome en Android a veces; Safari en iPhone casi nunca)
  function miraHW() { hw = null; let k = {}; try { k = vt.getCapabilities?.() ?? {}; } catch {} for (const n of ['exposureCompensation', 'brightness']) { const r = k[n]; if (r && typeof r.min === 'number' && r.max > r.min) { const base = vt.getSettings?.()[n]; hw = { n, r, base: typeof base === 'number' ? base : (r.min + r.max) / 2 }; break; } } }
  // «Más amplio»: dos caminos, y si el equipo no da ninguno el control no aparece.
  //   zoom: la cámara deja alejar bajo 1 (las traseras de varios lentes). lente: hay otra cámara para el mismo lado, ultra gran angular, y se cambia a ella.
  let angular = null; const lado = (l) => (/front|frontal|delanter/i.test(l) ? 'user' : /back|rear|traser|posterior/i.test(l) ? 'environment' : null);
  const zoomMin = () => { try { const z = vt.getCapabilities?.().zoom; return z && z.min < 1 && z.max >= 1 ? z.min : null; } catch { return null; } };
  async function buscaAngular() { angular = null; if (!esTelefono() || zoomMin() != null) return; try { const D = await navigator.mediaDevices.enumerateDevices(); angular = D.find((d) => d.kind === 'videoinput' && d.deviceId && /ultra/i.test(d.label) && lado(d.label) === A.camara)?.deviceId ?? null; } catch {} }
  const conZoom = () => { const m = zoomMin(); return m == null ? {} : { zoom: A.amplio ? m : 1 }; }, enAngular = () => !!angular && vt.getSettings?.().deviceId === angular;
  async function aplicaHW() {
    if (!hw) { const z = conZoom(); if ('zoom' in z) await vt.applyConstraints({ ...tamano(), advanced: [z] }).catch(() => {}); return; } const { n, r, base } = hw, t = (A.brillo - 100) / 100; let v = t >= 0 ? base + t * (r.max - base) : base + (t / 0.5) * (base - r.min);
    if (r.step) v = Math.round(v / r.step) * r.step; v = Math.min(r.max, Math.max(r.min, v));
    try { await vt.applyConstraints({ ...tamano(), advanced: [{ [n]: v, ...conZoom() }] }); } catch { hw = null; }
  }
  function corta(v) { const W = c.width, H = c.height, vw = v.videoWidth, vh = v.videoHeight, e = Math.max(W / vw, H / vh), sw = W / e, sh = H / e; return { sx: (vw - sw) / 2, sy: (vh - sh) / 2, sw, sh }; }
  const dibuja = () => { raf = requestAnimationFrame(dibuja); if (fuente.readyState >= 2 && fuente.videoWidth) pinta(fuente, hw ? 1 : A.brillo / 100, A.contraste / 100, corta(fuente)); };
  const mide = () => { [c.width, c.height] = MEDIDA[formaDe(A)]; };
  async function pon(s) {   // la cámara nueva entra al mismo lienzo
    if (suelto) return s.getTracks().forEach((t) => t.stop());
    cam.removeTrack(vt); vt = s.getVideoTracks()[0]; cam.addTrack(vt); fuente.srcObject = new MediaStream([vt]); await fuente.play().catch(() => {}); miraHW(); await aplicaHW();
  }
  // el lente que corresponde a «Más amplio» o «Normal». Si no abre, se queda en el que estaba
  async function ponLente() { if (!angular || A.amplio === enAngular()) return; vt.stop(); const s = await navigator.mediaDevices.getUserMedia({ video: A.amplio ? { ...tamano(), deviceId: { exact: angular } } : pideVideo(A) }).catch(() => null); if (s) return pon(s); A.amplio = !A.amplio; const v = await navigator.mediaDevices.getUserMedia({ video: pideVideo(A) }).catch(() => null); if (v) await pon(v); throw new Error('No pude abrir el lente más amplio.'); }
  const L = {
    async arranca() {
      fuente.srcObject = new MediaStream([vt]); await fuente.play().catch(() => {});
      if (!fuente.videoWidth) await new Promise((ok) => { fuente.onloadedmetadata = ok; setTimeout(ok, 3000); });
      mide();   // el tamaño queda fijo al grabar: cambiarlo a media grabación rompe el archivo
      const forzarGL = (() => { try { return localStorage.getItem('oficina.camara.gl') === '1'; } catch { return false; } })();
      pinta = !forzarGL && filtro2d() ? pintor2d(c) : pintorGL(c); if (!pinta) return false;
      miraHW(); await aplicaHW(); await buscaAngular(); if (A.amplio && angular) await ponLente().catch(() => {}); dibuja();
      salida = new MediaStream([...c.captureStream(30).getVideoTracks(), ...cam.getAudioTracks()]); return true;
    },
    salida: () => salida, puedeAmpliar: () => zoomMin() != null || !!angular, amplia: async () => { if (zoomMin() != null) await aplicaHW(); else await ponLente(); }, hw: () => hw?.n ?? null, aplica: aplicaHW, lente: () => vt.getSettings?.().deviceId ?? '',
    async forma() { mide(); },
    async camara(antes) {   // otra cámara sin cortar la grabación: el lienzo sigue y solo cambia lo que se dibuja. Si no abre, vuelve la de antes
      vt.stop(); let s;
      try { s = await navigator.mediaDevices.getUserMedia({ video: pideVideo(A, 'exact') }); }
      catch { s = await navigator.mediaDevices.getUserMedia({ video: pideVideo(antes) }).catch(() => null); if (s) await pon(s); throw new Error(esTelefono() ? 'Este equipo no tiene esa cámara.' : 'No pude abrir esa cámara.'); }
      await pon(s); await buscaAngular(); if (A.amplio && angular) await ponLente().catch(() => {});
    },
    suelta() { suelto = true; cancelAnimationFrame(raf); salida?.getVideoTracks().forEach((t) => t.stop()); fuente.srcObject = null; },
  };
  return L;
}

// El oído: mira lo que de verdad entrega el micrófono, antes y durante la toma. No toca la grabación: solo escucha la misma pista.
// Silencio digital (puros ceros) no es una pieza callada: un micrófono vivo siempre trae algo de ruido. Solo los ceros, o una pista muda o cortada, cuentan como «no te escucho».
//   estado: 'bien' · 'mudo' · 'nose' (el navegador todavía no deja medir: no se acusa a nadie)
const CERO = 1e-6, AL_PARTIR = 2000, EN_LA_TOMA = 3000;
// ¿muy bajito? Se miran los últimos 5 segundos, en dB. Medido con tomas reales: lo más fuerte de cada tramo anda en −15; en la que llegó bajita, entre −41 y −36.
// Tiene que haber voz (un segundo que sobresalga del ruido de la pieza): si está callado, no se le dice nada.
const BAJITO = -32, TRAMO = 62;
export const esBajito = (R) => { if (R.length < TRAMO || Math.max(...R) >= BAJITO) return false; const piso = Math.max(Math.min(...R) + 10, -55); return R.filter((x) => x > piso).length >= TRAMO / 5; };
function creaOido() {
  let ctx = null, nodo = null, an = null, pista = null, tic = null, b = null, ultimo = 0, desde = 0, nunca = true, ultMidio = 0, tramo = []; const o = { nivel: 0, bajo: false, estado: 'nose', huecos: 0, midio: 0 }, sin = () => !pista || pista.readyState === 'ended' || pista.muted;
  const mira = () => {
    const ya = performance.now(), paso = Math.min(500, ya - ultMidio); ultMidio = ya; if (ctx?.state === 'suspended' || ctx?.state === 'interrupted') ctx.resume().catch(() => {});
    let pico = 0, suma = 0; const mide = an && ctx.state === 'running' && !sin(); if (mide) { an.getFloatTimeDomainData(b); for (const x of b) { const y = Math.abs(x); suma += x * x; if (y > pico) pico = y; } tramo.push(10 * Math.log10(suma / b.length + 1e-9)); if (tramo.length > TRAMO) tramo.shift(); o.bajo = esBajito(tramo); }
    if (pico > CERO) { ultimo = ya; nunca = false; } if (!mide && !sin()) { desde = ultimo = ya; o.nivel = 0; o.estado = 'nose'; return; }   // sin poder medir no hay veredicto, y el plazo parte cuando se pueda
    const callado = ya - Math.max(ultimo, desde), antes = o.estado; o.nivel = pico <= CERO ? 0 : Math.max(0.04, Math.min(1, 1 + Math.log10(pico) / 2.6)); o.midio += paso; if (pico <= CERO && callado > 400) o.huecos += paso;
    o.estado = sin() && callado > 600 ? 'mudo' : callado > (nunca ? AL_PARTIR : EN_LA_TOMA) ? 'mudo' : pico > CERO ? 'bien' : antes;
  };
  return { ve: () => ({ ...o, mic: pista?.label ?? '' }), oyo: () => !nunca,
    pon(t) { pista = t ?? null; nodo?.disconnect(); nodo = null; nunca = true; desde = ultMidio = performance.now(); ultimo = 0; tramo = []; o.bajo = false; if (o.estado !== 'mudo') o.estado = 'nose'; o.nivel = 0;
      try { const C = window.AudioContext ?? window.webkitAudioContext; if (t && C) { ctx ??= new C(); ctx.resume?.().catch(() => {}); if (!an) { an = ctx.createAnalyser(); an.fftSize = 4096; b = new Float32Array(an.fftSize); } nodo = ctx.createMediaStreamSource(new MediaStream([t])); nodo.connect(an); } } catch { an = null; } tic ??= setInterval(mira, 80); },
    parte() { nunca = true; desde = performance.now(); ultimo = 0; o.huecos = 0; o.midio = 0; },   // empieza la toma: la cuenta es de ella
    suelta() { clearInterval(tic); tic = null; nodo?.disconnect(); ctx?.close().catch(() => {}); ctx = an = nodo = pista = null; } };
}
// El archivo ya grabado: ¿trae sonido? En un MP4 se lee cuánto pesa su pista de audio, sin descomprimirla (un video largo no cabe en la memoria del teléfono): el silencio digital pesa casi nada.
// true: trae · false: mudo · null: no se pudo saber
const POBRE = 400;   // bytes por segundo. Medido: una toma muda trae unos 190; una con voz, más de 12.000
export async function traeSonido(blob) {
  try { if (/mp4|quicktime|m4a/.test(blob.type)) return await sonidoMp4(blob); if (blob.size > 40 * 1048576) return null; const C = window.OfflineAudioContext ?? window.webkitOfflineAudioContext, x = await new C(1, 1, 48000).decodeAudioData(await blob.arrayBuffer()); for (let c = 0; c < x.numberOfChannels; c++) for (const y of x.getChannelData(c)) if (Math.abs(y) > 1e-5) return true; return false; } catch { return null; }
}
async function sonidoMp4(blob) {
  const caja = async (p) => { const v = new DataView(await blob.slice(p, p + 16).arrayBuffer()); if (v.byteLength < 8) return null; let n = v.getUint32(0); const t = String.fromCharCode(...[4, 5, 6, 7].map((i) => v.getUint8(i))); if (n === 1 && v.byteLength === 16) n = Number(v.getBigUint64(8)); if (n === 0) n = blob.size - p; return { t, n }; };
  const hijas = (v, a, z) => { const L = []; for (let p = a; p + 8 <= z;) { let n = v.getUint32(p), c = 8; if (n === 1) { n = Number(v.getBigUint64(p + 8)); c = 16; } if (n < 8) break; L.push({ t: String.fromCharCode(v.getUint8(p + 4), v.getUint8(p + 5), v.getUint8(p + 6), v.getUint8(p + 7)), a: p + c, z: Math.min(z, p + n) }); p += n; } return L; }, una = (v, x, ...R) => R.reduce((y, t) => y && hijas(v, y.a, y.z).find((k) => k.t === t), x);
  let audio = null, escala = 1, bytes = 0, dura = 0, defDura = 0, defPeso = 0;
  for (let p = 0, vueltas = 0; p < blob.size && vueltas < 50000; vueltas++) {
    const k = await caja(p); if (!k || k.n < 8) break;
    if (k.t === 'moov' || k.t === 'moof') {
      const v = new DataView(await blob.slice(p, p + k.n).arrayBuffer()), H = hijas(v, 8, v.byteLength);
      if (k.t === 'moov') { for (const tr of H.filter((x) => x.t === 'trak')) { const hd = una(v, tr, 'mdia', 'hdlr'); if (!hd || v.getUint32(hd.a + 8) !== 0x736f756e) continue; const tk = una(v, tr, 'tkhd'), md = una(v, tr, 'mdia', 'mdhd'), v1 = v.getUint8(md.a) === 1; audio = v.getUint32(tk.a + (v.getUint8(tk.a) === 1 ? 20 : 12)); escala = v.getUint32(md.a + (v1 ? 20 : 12)); const st = una(v, tr, 'mdia', 'minf', 'stbl', 'stsz'); if (st) { const fijo = v.getUint32(st.a + 4), n = v.getUint32(st.a + 8); if (n) dura += v1 ? Number(v.getBigUint64(md.a + 24)) : v.getUint32(md.a + 16); for (let i = 0; i < n; i++) bytes += fijo || v.getUint32(st.a + 12 + 4 * i); } }
        const mv = H.find((x) => x.t === 'mvex'); if (mv) for (const e of hijas(v, mv.a, mv.z)) if (e.t === 'trex' && v.getUint32(e.a + 4) === audio) { defDura = v.getUint32(e.a + 12); defPeso = v.getUint32(e.a + 16); } if (audio == null) return false; }
      else for (const tf of H.filter((x) => x.t === 'traf')) {
        const h = una(v, tf, 'tfhd'), f = v.getUint32(h.a) & 0xffffff; if (v.getUint32(h.a + 4) !== audio) continue; let q = h.a + 8, dd = defDura, dp = defPeso; if (f & 1) q += 8; if (f & 2) q += 4; if (f & 8) { dd = v.getUint32(q); q += 4; } if (f & 16) dp = v.getUint32(q);
        for (const r of hijas(v, tf.a, tf.z).filter((x) => x.t === 'trun')) { const g = v.getUint32(r.a) & 0xffffff, n = v.getUint32(r.a + 4); let w = r.a + 8 + (g & 1 ? 4 : 0) + (g & 4 ? 4 : 0); for (let i = 0; i < n; i++) { if (g & 256) { dura += v.getUint32(w); w += 4; } else dura += dd; if (g & 512) { bytes += v.getUint32(w); w += 4; } else bytes += dp; if (g & 1024) w += 4; if (g & 2048) w += 4; } }
      }
    } p += k.n;
  }
  return !dura ? (audio == null ? null : false) : bytes / (dura / escala) > POBRE;
}

// La grabación en sí, sin pantalla: abre el micrófono (y la cámara), graba y entrega el archivo. tipo: 'audio' | 'video'.
// En video graba el lienzo con los ajustes; si el navegador no deja (sin captureStream), graba la cámara tal cual y el ajuste queda solo en la vista previa (soloVista).
const FORMATOS = { audio: [['audio/mp4', 'm4a'], ['audio/webm;codecs=opus', 'webm'], ['audio/webm', 'webm'], ['audio/ogg;codecs=opus', 'ogg']], video: [['video/mp4', 'mp4'], ['video/webm;codecs=vp9,opus', 'webm'], ['video/webm;codecs=vp8,opus', 'webm'], ['video/webm', 'webm']] };
export const puedeGrabar = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
// Mientras graba, la oficina lo sabe (estados.mjs): su avatar va solo al Studio. Se avisa al empezar, cada 30 segundos y al terminar.
// estudio: false para lo que no es grabar una pieza (una nota de voz en el chat).
const DEMO = new URLSearchParams(location.search).get('grabar') === '1';
const avisaGrabando = (si) => { if (!DEMO) fetch('/api/estados', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ grabando: si }), keepalive: true }).catch(() => {}); };
export function grabacion(tipo, { estudio = true } = {}) {
  let stream = null, cam = null, lz = null, oido = null, pidioOtra = false, rec = null, trozos = [], t0 = 0, luz = null, fin = null, late = null, pausado = 0, quieto = 0; const A = ajustesCamara(), corrido = () => (t0 ? ((quieto || Date.now()) - t0 - pausado) / 1000 : 0);   // pausado: lo que estuvo en pausa no está en el archivo
  const alAire = (si) => { if (!estudio || Boolean(late) === si) return; clearInterval(late); late = si ? setInterval(() => avisaGrabando(true), 30000) : null; avisaGrabando(si); };
  // cambia el micrófono de todo lo que lo usa: lo que se graba y el oído
  const ponVoz = (n) => { for (const x of new Set([cam, stream])) { x.getAudioTracks().forEach((t) => { t.stop(); x.removeTrack(t); }); x.addTrack(n); } oido?.pon(n); };
  const g = {
    oye: () => oido?.ve() ?? null,
    // ¿se escucha? Contesta apenas llega sonido (al tiro, con un micrófono vivo) o a los 2 segundos. Si no, vuelve a pedir el micrófono, una sola vez
    async escucha() {
      if (!oido) return true; const espera = async (otra) => { for (const t = Date.now(); oido && Date.now() - t < AL_PARTIR + 900;) { const v = oido.ve(); if (v.estado === 'bien') return true; if (v.estado === 'mudo' && !(otra && Date.now() - t < AL_PARTIR)) return false; await new Promise((ok) => setTimeout(ok, 60)); } return oido?.ve().estado !== 'mudo'; };
      if (await espera()) return true; if (!oido || pidioOtra || rec) return false; pidioOtra = true;
      let s; try { s = await navigator.mediaDevices.getUserMedia({ audio: pideVoz(A) }); } catch { return false; } const n = s.getAudioTracks()[0]; if (!cam || !n || rec) { n?.stop(); return false; } ponVoz(n); return espera(true);
    },
    stream: () => stream, segundos: () => Math.round(corrido()), ahora: corrido,
    // pausar sin cortar el archivo. false: este navegador no deja
    pausa() { try { rec.pause(); } catch { return false; } if (rec.state !== 'paused') return false; quieto = Date.now(); return true; },
    sigue() { try { rec.resume(); } catch { return false; } if (rec.state !== 'recording') return false; pausado += Date.now() - quieto; quieto = 0; return true; },
    grabando: () => rec?.state === 'recording',
    ajustes: () => A, soloVista: () => tipo === 'video' && !!stream && !lz, brilloDeCamara: () => lz?.hw() ?? null, puedeAmpliar: () => lz?.puedeAmpliar() ?? false, lente: () => lz?.lente() ?? cam?.getVideoTracks()[0]?.getSettings?.().deviceId ?? '',
    async abre() {   // pide permiso; devuelve el stream (para mostrar la cámara antes de grabar)
      if (stream) return stream;
      const pide = tipo === 'video' ? { audio: pideVoz(A), video: pideVideo(A) } : { audio: pideVoz(A) };
      try { cam = await navigator.mediaDevices.getUserMedia(pide); } catch (e) { throw new Error(e?.name === 'NotAllowedError' ? `El navegador no tiene permiso para ${tipo === 'video' ? 'la cámara' : 'el micrófono'}. Toca de nuevo y elige Permitir.` : `No pude abrir ${tipo === 'video' ? 'la cámara' : 'el micrófono'}.`); }
      stream = cam;
      if (tipo === 'video') { lz = lienzoDeCamara(cam, A); try { if (lz && await lz.arranca()) stream = lz.salida(); else { lz?.suelta(); lz = null; } } catch { lz?.suelta(); lz = null; } }
      if (estudio) { oido = creaOido(); oido.pon(cam.getAudioTracks()[0]); } return stream;
    },
    // un ajuste cambió: brillo y contraste se ven al tiro (y se graban); la cámara se cambia sin cortar si graba el lienzo
    async ajusta(cambio) {
      const antes = { ...A }, vuelve = (e) => { Object.assign(A, Object.fromEntries(Object.keys(cambio).map((k) => [k, antes[k]]))); guardaAjustes(A); throw e; }, andando = () => rec && rec.state !== 'inactive';
      if (('forma' in cambio || 'mic' in cambio) && andando()) throw new Error('Eso se cambia antes de grabar.');
      Object.assign(A, cambio); guardaAjustes(A); if (!cam) return;
      if (A.camara !== antes.camara || A.lente !== antes.lente) { if (!lz) vuelve(new Error('En este navegador la cámara se cambia antes de grabar.')); try { await lz.camara(antes); } catch (e) { vuelve(e); } }
      else if ('forma' in cambio) await lz?.forma();
      else if ('mic' in cambio) {
        let s; try { s = await navigator.mediaDevices.getUserMedia({ audio: pideVoz(A, 'exact') }); } catch { vuelve(new Error('No pude abrir ese micrófono.')); }
        const n = s.getAudioTracks()[0]; if (!cam) return n.stop(); if (andando()) { n.stop(); vuelve(new Error('Eso se cambia antes de grabar.')); }
        pidioOtra = false; ponVoz(n);
      }
      else if ('amplio' in cambio) try { await lz?.amplia(); } catch (e) { vuelve(e); }
      else if ('brillo' in cambio) await lz?.aplica();
    },
    async empieza() {
      await g.abre(); const T = FORMATOS[tipo].find(([m]) => MediaRecorder.isTypeSupported?.(m)); trozos = [];
      try { rec = new MediaRecorder(stream, T ? { mimeType: T[0], ...(tipo === 'audio' ? { audioBitsPerSecond: 128000 } : { videoBitsPerSecond: 6000000 }) } : undefined); } catch { rec = new MediaRecorder(stream); }
      fin = new Promise((ok, mal) => { rec.ondataavailable = (e) => { if (e.data?.size) trozos.push(e.data); }; rec.onerror = () => mal(new Error('Se cortó la grabación. Prueba de nuevo.')); rec.onstop = () => { const m = rec.mimeType || T?.[0] || (tipo === 'video' ? 'video/mp4' : 'audio/mp4'), blob = new Blob(trozos, { type: m }); trozos = []; ok({ blob, ext: /webm/.test(m) ? 'webm' : /ogg/.test(m) ? 'ogg' : tipo === 'video' ? 'mp4' : 'm4a', segundos: Math.max(1, Math.round(corrido())) }); }; });
      rec.start(1000); t0 = Date.now(); pausado = quieto = 0; oido?.parte(); alAire(true); navigator.wakeLock?.request('screen').then((w) => { if (g.grabando()) luz = w; else w.release(); }).catch(() => {});
    },
    async para() { if (!rec || rec.state === 'inactive') throw new Error('No estaba grabando.'); const oyo = oido?.oyo(), v = oido?.ve(); rec.stop(); alAire(false); const r = await fin; luz?.release?.(); luz = null; if (!r.blob.size) throw new Error('La grabación llegó vacía. Prueba de nuevo.'); if (v) { const s = await traeSonido(r.blob); r.mudo = s === false || (s == null && !oyo && v.midio > 1500); r.huecos = r.mudo ? 0 : Math.round(v.huecos / 1000); } return r; },   // manda el archivo; el oído, si el archivo no se pudo leer
    suelta() { alAire(false); try { if (rec && rec.state !== 'inactive') { rec.onstop = null; rec.stop(); } } catch {} lz?.suelta(); lz = null; oido?.suelta(); oido = null; pidioOtra = false; cam?.getTracks().forEach((t) => t.stop()); cam = null; stream = null; luz?.release?.(); luz = null; t0 = 0; },
  };
  return g;
}

// El medidor: qué micrófono es, cuánto se oye y, si no se oye nada, el aviso grande. Lo usan la grabadora y el lector con cámara. mira(G) lo pone al día; vibra si el sonido se cae en plena toma
export const NO_ESCUCHO = 'No te escucho: revisa el micrófono', MUY_BAJITO = 'Te escucho muy bajito: acércate';
export function creaMedidor({ h }) {
  const barra = h('i'), nombre = h('span', { class: 'md-mic' }), aviso = h('p', { class: 'md-aviso', role: 'alert', hidden: true }), nodo = h('div', { class: 'medidor' }, aviso, h('div', { class: 'md-fila' }, h('span', { class: 'md-barra', role: 'img', 'aria-label': 'Volumen de tu voz' }, barra), nombre)); let tic = null, antes = '';
  const ve = (G) => { const v = G?.oye?.(); nodo.hidden = !v; if (!v) return; const mudo = v.estado === 'mudo'; barra.style.transform = `scaleX(${v.nivel})`; const n = v.mic || 'Micrófono'; if (nombre.textContent !== n) nombre.textContent = n; nodo.classList.toggle('mudo', mudo); const dice = mudo ? NO_ESCUCHO : v.bajo ? MUY_BAJITO : ''; if (aviso.textContent !== dice) { aviso.textContent = dice; aviso.hidden = !dice; } if (mudo && antes !== 'mudo' && G.grabando()) navigator.vibrate?.([200, 100, 200]); antes = v.estado; };
  return { nodo, mira(G) { clearInterval(tic); antes = ''; ve(G); tic = setInterval(() => ve(G), 80); }, para() { clearInterval(tic); tic = null; } };
}
export const dichoHuecos = (s) => `Ojo: hubo ${s} segundos sin sonido. Escúchalo antes de enviarlo.`;

// La pieza con pantalla: Grabar → (cámara en vivo) → Parar. Lo grabado pasa al panel «¿Qué hago con esto?» (envio.js), que lo muestra y lo sube. Se arma una vez y conserva su estado entre repintadas.
// o: { h, ico, tipo, ejemplo, nombre: () => 'texto para el archivo', rotulo?, alGrabar({ blob, nombre, segundos, grabado }, repite) }
export function creaGrabadora(o) {
  const { h, ico, tipo, ejemplo } = o, video = tipo === 'video', caja = h('div', { class: `gb gb-${tipo}` }); let st = 'lista', G = null, error = '', tic = null, abiertos = false, muda = null; const medidor = creaMedidor({ h });
  const vivo = h('video', { class: 'gb-vivo', muted: true, playsinline: true, autoplay: true }); vivo.muted = true;
  const falla = (t) => { clearInterval(tic); medidor.para(); G?.suelta(); G = null; error = t; st = 'falla'; pinta(); };
  // ---------- ajustes de la cámara: un panel que se arma una vez (moverlo no corta el deslizador que se está usando)
  const pantalla = video && h('div', { class: 'gb-pantalla' }), btnAj = video && h('button', { type: 'button', class: 'gb-aj-btn', 'aria-expanded': 'false', onclick: () => { abiertos = !abiertos; pinta(); } }, 'Ajustes');
  // ---------- vertical u horizontal: a la vista antes de abrir la cámara y en la vista previa; mientras graba, no
  const forma = video && h('div', { class: 'gb-forma', role: 'group', 'aria-label': 'Forma del video' }, [['vertical', 'Vertical'], ['horizontal', 'Horizontal']].map(([f, rot]) => h('button', { type: 'button', 'data-forma': f, onclick: () => ponForma(f) }, h('i', { 'aria-hidden': 'true' }), rot)));
  const gira = video && h('p', { class: 'gb-gira' }, 'Gira el teléfono: acostado entra más imagen.');
  function reflejaForma() { const f = formaDe(G?.ajustes()); caja.classList.toggle('fh', f === 'horizontal'); caja.classList.toggle('fv', f === 'vertical'); forma.querySelectorAll('button').forEach((x) => { x.setAttribute('aria-pressed', String(x.dataset.forma === f)); x.disabled = st === 'pidiendo'; }); }
  async function ponForma(f) { try { if (G) { const p = G.ajusta({ forma: f }); reflejaForma(); await p; } else guardaAjustes({ ...ajustesCamara(), forma: f }); } catch (e) { o.avisa?.(e.message); } reflejaForma(); }
  const panel = video && creaAjustes();
  if (video) navigator.mediaDevices?.addEventListener?.('devicechange', () => { if (G) panel.equipos(); });
  function creaAjustes() {
    const A = ajustesCamara(), nota = h('p', { class: 'gb-aj-nota' });
    const cambia = async (c) => { try { await G?.ajusta(c); } catch (e) { o.avisa?.(e.message); } refleja(); };
    const desliza = (n, rot) => {
      const sal = h('output', null, `${A[n]} %`), inp = h('input', { type: 'range', min: 50, max: 200, step: 5, value: A[n], 'aria-label': rot });
      inp.addEventListener('input', () => { A[n] = Number(inp.value); sal.textContent = `${A[n]} %`; cambia({ [n]: A[n] }); });
      return { nodo: h('label', { class: 'gb-aj-fila' }, h('span', null, rot), inp, sal), pon: (v) => { inp.value = v; sal.textContent = `${v} %`; } };
    };
    const br = desliza('brillo', 'Brillo'), co = desliza('contraste', 'Contraste');
    const cam = (cual, rot) => h('button', { type: 'button', 'data-cam': cual, onclick: () => { if (A.camara !== cual) { A.camara = cual; cambia({ camara: cual }); } } }, rot);
    const camaras = h('div', { class: 'gb-aj-seg', role: 'group', 'aria-label': 'Cámara' }, cam('user', 'Frontal'), cam('environment', 'Trasera'));
    // en el computador: qué cámara y qué micrófono, solo si hay más de uno (los nombres llegan después del permiso)
    const elige = (rot, k) => { const s = h('select', { onchange: () => cambia({ [k]: s.value }) }), nodo = h('label', { class: 'gb-aj-elige', hidden: true }, h('span', null, rot), s); return { s, nodo }; }, lente = elige('Cámara', 'lente'), mic = elige('Micrófono', 'mic');
    const equiposFila = h('div', { class: 'gb-aj-equipos', hidden: true }, lente.nodo, mic.nodo);
    async function equipos() {
      if (esTelefono()) return; let D = []; try { D = await navigator.mediaDevices.enumerateDevices(); } catch {} if (!G) return;
      const pon = (x, clase, rot, primera) => { const L = D.filter((d) => d.kind === clase && d.deviceId && !['default', 'communications'].includes(d.deviceId)); x.s.replaceChildren(...[primera && h('option', { value: '' }, primera), ...L.map((d, i) => h('option', { value: d.deviceId }, d.label || `${rot} ${i + 1}`))].filter(Boolean)); x.nodo.hidden = L.length < 2; };
      pon(lente, 'videoinput', 'Cámara'); pon(mic, 'audioinput', 'Micrófono', 'El predeterminado'); equiposFila.hidden = lente.nodo.hidden && mic.nodo.hidden; refleja();
    }
    const espejo = h('button', { type: 'button', class: 'gb-aj-espejo', onclick: () => { A.espejo = !A.espejo; cambia({ espejo: A.espejo }); } }, 'Espejo');
    // solo si la cámara puede: en las que no, el control no aparece
    const amp = (si, rot) => h('button', { type: 'button', 'data-amplio': si ? '1' : '0', onclick: () => { if (A.amplio !== si) { A.amplio = si; cambia({ amplio: si }); } } }, rot), amplitud = h('div', { class: 'gb-aj-seg gb-aj-amplio', role: 'group', 'aria-label': 'Qué tan amplio se ve', hidden: true }, amp(false, 'Normal'), amp(true, 'Más amplio'));
    const vuelve = h('button', { type: 'button', class: 'gb-aj-vuelve', onclick: () => { A.brillo = 100; A.contraste = 100; br.pon(100); co.pon(100); cambia({ brillo: 100, contraste: 100 }); } }, 'Restablecer');
    function refleja() {
      const B = G?.ajustes() ?? A; Object.assign(A, B);
      if (G) { lente.s.value = G.lente(); mic.s.value = A.mic; if (mic.s.selectedIndex < 0) mic.s.value = ''; mic.s.disabled = st === 'grabando'; }
      camaras.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cam === A.camara))); espejo.setAttribute('aria-pressed', String(A.espejo)); amplitud.hidden = !G?.puedeAmpliar(); amplitud.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.amplio === '1') === A.amplio)));
      pantalla.classList.toggle('espejo', A.espejo);
      vivo.style.filter = G?.soloVista() && (A.brillo !== 100 || A.contraste !== 100) ? `brightness(${A.brillo / 100}) contrast(${A.contraste / 100})` : '';
      nota.textContent = G?.soloVista() ? 'Este navegador graba la cámara tal cual: el brillo y el contraste se ven acá, pero no quedan en el video.' : G?.brilloDeCamara() ? 'El brillo lo ajusta la cámara misma; el contraste, la grabación.' : 'Lo que ves es lo que se graba.';
      pantalla.classList.toggle('tal-cual', !!G?.soloVista()); if (G?.soloVista()) nota.textContent += ' La forma también es la de la cámara.';
    }
    const nodo = h('div', { class: 'gb-aj', role: 'group', 'aria-label': 'Ajustes de la cámara' }, equiposFila, h('div', { class: 'gb-aj-luz' }, br.nodo, co.nodo), h('div', { class: `gb-aj-par${esTelefono() ? '' : ' una'}` }, esTelefono() && camaras, espejo), amplitud, h('div', { class: 'gb-aj-pie' }, nota, vuelve));
    refleja(); return { nodo, refleja, equipos };
  }
  async function abreCamara() { G = grabacion(tipo); const s = await G.abre(); medidor.mira(G); if (video) { vivo.srcObject = s; vivo.play?.().catch(() => {}); panel.refleja(); panel.equipos(); } }
  async function mira() {   // abrir la cámara sin grabar, para dejarla a gusto antes
    if (ejemplo) return o.avisa?.('Modo Grabar: es un ejemplo, acá no se abre la cámara');
    error = ''; if (!puedeGrabar()) { st = 'sin'; return pinta(); }
    st = 'pidiendo'; abiertos = true; pinta(); try { await abreCamara(); } catch (e) { return falla(e.message); } st = 'mirando'; pinta(); G?.escucha();
  }
  function cierraCamara() { medidor.para(); G?.suelta(); G = null; vivo.srcObject = null; st = 'lista'; pinta(); }
  async function parte() {
    if (ejemplo) return o.avisa?.('Modo Grabar: es un ejemplo, acá no se graba ni se sube nada');
    const yaAbierta = st === 'mirando' && G; error = ''; muda = null; if (!puedeGrabar()) { st = 'sin'; return pinta(); }
    if (!yaAbierta) { st = 'pidiendo'; pinta(); }
    try {
      if (!yaAbierta) { await abreCamara(); const g = G, oye = await g.escucha(); if (G !== g) return; if (!oye) { st = 'mirando'; return pinta(); } }   // no parte una toma muda: queda la cámara abierta con el aviso, y él decide
      await G.empieza();
    } catch (e) { return falla(e.message); }
    st = 'grabando'; pinta(); tic = setInterval(() => { const x = caja.querySelector('.reloj'); if (x) x.textContent = mmss(G?.segundos() ?? 0); if ((G?.segundos() ?? 0) >= (video ? 900 : 600)) corta(); }, 500);
  }
  // con sonido, sigue al panel; sin sonido, primero lo dice y ofrece grabar de nuevo
  const entrega = (r) => { if (r.huecos >= 3) o.avisa?.(dichoHuecos(r.huecos)); o.alGrabar?.({ blob: r.blob, nombre: `${video ? 'video' : 'voz'}-${nombreDe(o.nombre?.() ?? 'hoy')}.${r.ext}`, segundos: r.segundos, grabado: true }, parte); };
  async function corta() { if (st !== 'grabando') return; clearInterval(tic); medidor.para(); st = 'pidiendo'; let r; try { r = await G.para(); } catch (e) { return falla(e.message); } G?.suelta(); G = null; vivo.srcObject = null; muda = r.mudo ? r : null; st = muda ? 'muda' : 'lista'; pinta(); if (!muda) entrega(r); }
  const b = (clase, texto, f) => h('button', { class: `boton ${clase}`, type: 'button', onclick: f }, texto), nombre = o.rotulo ?? (video ? 'Grabar video' : 'Grabar audio');
  function pinta() {
    caja.classList.toggle('grabando', st === 'grabando'); caja.classList.toggle('con-ajustes', video && abiertos && ['mirando', 'grabando'].includes(st)); caja.classList.toggle('en-camara', video && ['pidiendo', 'mirando', 'grabando'].includes(st)); if (video) reflejaForma(); const L = [];
    if (video && ['pidiendo', 'mirando', 'grabando'].includes(st)) {
      btnAj.setAttribute('aria-expanded', String(abiertos)); btnAj.disabled = st === 'pidiendo';
      pantalla.replaceChildren(...[vivo, st === 'grabando' && h('p', { class: 'gb-rec', role: 'status' }, h('i', { class: 'punto late' }), h('span', { class: 'reloj' }, mmss(G?.segundos() ?? 0))), btnAj, medidor.nodo].filter(Boolean));
      if (st !== 'grabando') L.push(forma, gira); if (abiertos && st !== 'pidiendo') { panel.refleja(); L.push(panel.nodo); }
    }
    if (st === 'lista') L.push(video && forma, b('', [h('i', { class: 'punto' }), nombre], parte), video && h('button', { type: 'button', class: 'gb-aj-abre', onclick: mira }, esTelefono() ? 'Ajustes de cámara: brillo, contraste, frontal o trasera' : 'Ver la cámara antes de grabar: brillo, cámara y micrófono'), h('p', { class: 'nota' }, ejemplo ? 'Modo Grabar: es un ejemplo.' : 'Se graba acá. Al parar puedes decirme qué hago con eso.'));
    else if (st === 'pidiendo') L.push(h('p', { class: 'gb-msj' }, `Dale permiso ${video ? 'a la cámara' : 'al micrófono'}…`));
    else if (st === 'mirando') L.push(h('div', { class: 'gb-par' }, b('', [h('i', { class: 'punto' }), 'Grabar'], parte), b('suave', video ? 'Cerrar cámara' : 'Cerrar', cierraCamara)), !video && medidor.nodo);
    else if (st === 'grabando') L.push(!video && h('p', { class: 'gb-rec', role: 'status' }, h('i', { class: 'punto late' }), h('span', { class: 'reloj' }, mmss(G?.segundos() ?? 0)), 'Grabando'), !video && medidor.nodo, b('para', 'Parar', corta));
    else if (st === 'muda') L.push(h('p', { class: 'md-muda', role: 'alert' }, h('b', null, 'Esta toma quedó sin sonido'), h('span', null, `Duró ${mmss(muda.segundos)} y no se escucha nada. Revisa el micrófono: si es inalámbrico, que esté prendido y conectado.`)), b('', [h('i', { class: 'punto' }), 'Grabar de nuevo'], parte), b('suave', 'Usarla igual, sin sonido', () => { const r = muda; muda = null; st = 'lista'; pinta(); entrega(r); }));
    else if (st === 'sin') L.push(h('p', { class: 'mal' }, 'Este navegador no deja grabar acá. Usa «Subir archivo».'));
    else L.push(h('p', { class: 'mal', role: 'alert' }, error), b('', [h('i', { class: 'punto' }), nombre], parte));
    const N = L.filter(Boolean); caja.replaceChildren(...(caja.classList.contains('en-camara') ? [pantalla, h('div', { class: 'gb-lado' }, N)] : N)); if (vivo.srcObject && vivo.isConnected) vivo.play?.().catch(() => {});   // moverlo en la página lo pausa
  }
  pinta();
  return { nodo: caja, ocupada: () => ['grabando', 'pidiendo'].includes(st), deja: () => { clearInterval(tic); medidor.para(); muda = null; G?.suelta(); G = null; vivo.srcObject = null; st = 'lista'; pinta(); } };
}

// Elegir archivos sueltos (fotos, videos, audios, PDF). alElegir recibe [{ blob, nombre }]; lo que sigue es del panel (envio.js).
export function creaSubidor({ h, ejemplo, avisa, alElegir }) {
  const elige = h('input', { type: 'file', multiple: true, hidden: true }); elige.addEventListener('change', () => { const L = [...elige.files].map((f) => ({ blob: f, nombre: f.name })); elige.value = ''; if (L.length) alElegir(L); });
  return { elige, abre: () => (ejemplo ? avisa?.('Modo Grabar: es un ejemplo, acá no se sube nada') : elige.click()) };
}
