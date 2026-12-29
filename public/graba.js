// Grabar y subir desde el navegador: la voz o el video con la cámara (MediaRecorder) y archivos sueltos. Lo usan Hoy (Studio Quick Launch) y Studio (grabar con el guion en pantalla).
// Todo va al Mac por el mismo PUT /api/subir de /subir.html, en pedazos y en orden. Nada se publica ni se envía: «Recibido» es que llegó al Mac.
// Modo Grabar (ejemplo): no pide micrófono ni cámara y no sube nada.
export const PEDAZO = 16 * 1024 * 1024, TOPE = 1200 * 1024 * 1024;   // el tope de verdad lo pone subidas.mjs; si es menor, su mensaje es el que se muestra
export const mb = (n) => `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace('.', ',')} MB`, mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const duerme = (ms) => new Promise((r) => setTimeout(r, ms)), ahora = () => new Date().toTimeString().slice(0, 5);
const nuevoId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
export const nombreDe = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'grabacion';

// Sube en pedazos. extra: { pieza, tipo } si la subida es para una tarjeta (lo resuelve el servidor). La función que devuelve se puede llamar de nuevo: sigue desde donde quedó.
// ruta: /api/subir (Hoy y Studio) o /api/adjuntos (los archivos del chat, que van a otra carpeta).
export function subida(cuerpo, nombre, extra, alAvance, ruta = '/api/subir') {
  const t = { id: nuevoId(), desde: 0 };
  const pedazo = () => new Promise((ok, mal) => { const x = new XMLHttpRequest(), fin = Math.min(t.desde + PEDAZO, cuerpo.size), q = new URLSearchParams({ id: t.id, total: cuerpo.size, desde: t.desde, ...(extra ?? {}) }); x.open('PUT', `${ruta}?${q}`); x.timeout = 300000; x.setRequestHeader('Content-Type', 'application/octet-stream'); x.setRequestHeader('X-Nombre-Archivo', encodeURIComponent(String(nombre).toWellFormed())); x.upload.onprogress = (e) => alAvance?.(t.desde + e.loaded, cuerpo.size); x.onload = () => { let d = {}; try { d = JSON.parse(x.responseText); } catch {} ok({ codigo: x.status, d }); }; x.onerror = x.ontimeout = () => mal(new Error('señal')); x.send(cuerpo.slice(t.desde, fin)); });
  return async () => {
    for (let fallos = 0; ;) {
      let r; try { r = await pedazo(); } catch { if (++fallos > 4) throw new Error('Se cortó la señal. Lo que ya subió no se pierde.'); await duerme(1500 * fallos); continue; }
      if (r.codigo === 401) throw new Error('Se venció tu clave. Entra de nuevo en otra pestaña y toca Reintentar.');
      if (r.codigo === 409 && Number.isSafeInteger(r.d.desde)) { t.desde = r.d.desde; if (++fallos > 5) throw new Error('No calzan los pedazos.'); continue; }
      if (r.codigo !== 200) { if (r.codigo >= 500 && r.codigo !== 507 && ++fallos <= 4) { await duerme(1500 * fallos); continue; } throw new Error(r.d.error || `No se pudo (${r.codigo}).`); }
      fallos = 0; if (r.d.listo) return r.d; t.desde = r.d.desde;
    }
  };
}

// Ajustes de la cámara: brillo, contraste,
// cámara frontal o trasera y espejo de la vista previa. Se guardan en este navegador (localStorage) y valen también para el lector con cámara.
// Forma: vertical u horizontal, y en el computador qué cámara (lente) y qué micrófono (mic).
// Sin elegir: vertical en el teléfono, horizontal en el computador. El archivo sale siempre de 1080×1920 o 1920×1080: se recorta el centro de lo que entregue la cámara, sin estirar.
const CLAVE = 'oficina.camara', BASE = { brillo: 100, contraste: 100, camara: 'user', espejo: true, forma: null, lente: '', mic: '' }; let memoria = null;
export const ajustesCamara = () => { try { return { ...BASE, ...memoria, ...JSON.parse(localStorage.getItem(CLAVE) || '{}') }; } catch { return { ...BASE, ...memoria }; } };
const guardaAjustes = (A) => { memoria = Object.fromEntries(Object.keys(BASE).map((k) => [k, A[k]])); try { localStorage.setItem(CLAVE, JSON.stringify(memoria)); } catch {} };
export const esTelefono = () => matchMedia('(pointer: coarse)').matches;   // el puntero principal es el dedo
export const formaDe = (A = ajustesCamara()) => (['vertical', 'horizontal'].includes(A.forma) ? A.forma : esTelefono() ? 'vertical' : 'horizontal');
const MEDIDA = { vertical: [1080, 1920], horizontal: [1920, 1080] };
// La webcam siempre entrega horizontal: se le pide así en las dos formas y el lienzo recorta. Al teléfono se le pide la forma elegida.
const tamano = (A) => { const [w, a] = MEDIDA[esTelefono() ? formaDe(A) : 'horizontal']; return { width: { ideal: w }, height: { ideal: a } }; };
const pideVideo = (A, modo = 'ideal') => ({ ...tamano(A), ...(esTelefono() ? { facingMode: { [modo]: A.camara } } : A.lente ? { deviceId: { [modo]: A.lente } } : {}) });
const pideVoz = (A, modo = 'ideal') => ({ echoCancellation: true, ...(!esTelefono() && A.mic ? { deviceId: { [modo]: A.mic } } : {}) });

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
  async function aplicaHW() {
    if (!hw) return; const { n, r, base } = hw, t = (A.brillo - 100) / 100; let v = t >= 0 ? base + t * (r.max - base) : base + (t / 0.5) * (base - r.min);
    if (r.step) v = Math.round(v / r.step) * r.step; v = Math.min(r.max, Math.max(r.min, v));
    try { await vt.applyConstraints({ advanced: [{ [n]: v }] }); } catch { hw = null; }
  }
  function corta(v) { const W = c.width, H = c.height, vw = v.videoWidth, vh = v.videoHeight, e = Math.max(W / vw, H / vh), sw = W / e, sh = H / e; return { sx: (vw - sw) / 2, sy: (vh - sh) / 2, sw, sh }; }
  const dibuja = () => { raf = requestAnimationFrame(dibuja); if (fuente.readyState >= 2 && fuente.videoWidth) pinta(fuente, hw ? 1 : A.brillo / 100, A.contraste / 100, corta(fuente)); };
  const mide = () => { [c.width, c.height] = MEDIDA[formaDe(A)]; };
  async function pon(s) {   // la cámara nueva entra al mismo lienzo
    if (suelto) return s.getTracks().forEach((t) => t.stop());
    cam.removeTrack(vt); vt = s.getVideoTracks()[0]; cam.addTrack(vt); fuente.srcObject = new MediaStream([vt]); await fuente.play().catch(() => {}); miraHW(); await aplicaHW();
  }
  const L = {
    async arranca() {
      fuente.srcObject = new MediaStream([vt]); await fuente.play().catch(() => {});
      if (!fuente.videoWidth) await new Promise((ok) => { fuente.onloadedmetadata = ok; setTimeout(ok, 3000); });
      mide();   // el tamaño queda fijo al grabar: cambiarlo a media grabación rompe el archivo
      const forzarGL = (() => { try { return localStorage.getItem('oficina.camara.gl') === '1'; } catch { return false; } })();
      pinta = !forzarGL && filtro2d() ? pintor2d(c) : pintorGL(c); if (!pinta) return false;
      miraHW(); await aplicaHW(); dibuja();
      salida = new MediaStream([...c.captureStream(30).getVideoTracks(), ...cam.getAudioTracks()]); return true;
    },
    salida: () => salida, hw: () => hw?.n ?? null, aplica: aplicaHW, lente: () => vt.getSettings?.().deviceId ?? '',
    async forma() { mide(); if (esTelefono()) { await vt.applyConstraints(tamano(A)).catch(() => {}); await aplicaHW(); } },
    async camara(antes) {   // otra cámara sin cortar la grabación: el lienzo sigue y solo cambia lo que se dibuja. Si no abre, vuelve la de antes
      vt.stop(); let s;
      try { s = await navigator.mediaDevices.getUserMedia({ video: pideVideo(A, 'exact') }); }
      catch { s = await navigator.mediaDevices.getUserMedia({ video: pideVideo(antes) }).catch(() => null); if (s) await pon(s); throw new Error(esTelefono() ? 'Este equipo no tiene esa cámara.' : 'No pude abrir esa cámara.'); }
      await pon(s);
    },
    suelta() { suelto = true; cancelAnimationFrame(raf); salida?.getVideoTracks().forEach((t) => t.stop()); fuente.srcObject = null; },
  };
  return L;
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
  let stream = null, cam = null, lz = null, rec = null, trozos = [], t0 = 0, luz = null, fin = null, late = null; const A = ajustesCamara();
  const alAire = (si) => { if (!estudio || Boolean(late) === si) return; clearInterval(late); late = si ? setInterval(() => avisaGrabando(true), 30000) : null; avisaGrabando(si); };
  const g = {
    stream: () => stream, segundos: () => (t0 ? Math.round((Date.now() - t0) / 1000) : 0), grabando: () => rec?.state === 'recording',
    ajustes: () => A, soloVista: () => tipo === 'video' && !!stream && !lz, brilloDeCamara: () => lz?.hw() ?? null, lente: () => lz?.lente() ?? cam?.getVideoTracks()[0]?.getSettings?.().deviceId ?? '',
    async abre() {   // pide permiso; devuelve el stream (para mostrar la cámara antes de grabar)
      if (stream) return stream;
      const pide = tipo === 'video' ? { audio: pideVoz(A), video: pideVideo(A) } : { audio: { echoCancellation: false, noiseSuppression: false } };
      try { cam = await navigator.mediaDevices.getUserMedia(pide); } catch (e) { throw new Error(e?.name === 'NotAllowedError' ? `El navegador no tiene permiso para ${tipo === 'video' ? 'la cámara' : 'el micrófono'}. Toca de nuevo y elige Permitir.` : `No pude abrir ${tipo === 'video' ? 'la cámara' : 'el micrófono'}.`); }
      stream = cam;
      if (tipo === 'video') { lz = lienzoDeCamara(cam, A); try { if (lz && await lz.arranca()) stream = lz.salida(); else { lz?.suelta(); lz = null; } } catch { lz?.suelta(); lz = null; } }
      return stream;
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
        for (const x of new Set([cam, stream])) { x.getAudioTracks().forEach((t) => { t.stop(); x.removeTrack(t); }); x.addTrack(n); }
      }
      else if ('brillo' in cambio) await lz?.aplica();
    },
    async empieza() {
      await g.abre(); const T = FORMATOS[tipo].find(([m]) => MediaRecorder.isTypeSupported?.(m)); trozos = [];
      try { rec = new MediaRecorder(stream, T ? { mimeType: T[0], ...(tipo === 'audio' ? { audioBitsPerSecond: 128000 } : { videoBitsPerSecond: 6000000 }) } : undefined); } catch { rec = new MediaRecorder(stream); }
      fin = new Promise((ok, mal) => { rec.ondataavailable = (e) => { if (e.data?.size) trozos.push(e.data); }; rec.onerror = () => mal(new Error('Se cortó la grabación. Prueba de nuevo.')); rec.onstop = () => { const m = rec.mimeType || T?.[0] || (tipo === 'video' ? 'video/mp4' : 'audio/mp4'), blob = new Blob(trozos, { type: m }); trozos = []; ok({ blob, ext: /webm/.test(m) ? 'webm' : /ogg/.test(m) ? 'ogg' : tipo === 'video' ? 'mp4' : 'm4a', segundos: Math.max(1, Math.round((Date.now() - t0) / 1000)) }); }; });
      rec.start(1000); t0 = Date.now(); alAire(true); navigator.wakeLock?.request('screen').then((w) => { if (g.grabando()) luz = w; else w.release(); }).catch(() => {});
    },
    async para() { if (!rec || rec.state === 'inactive') throw new Error('No estaba grabando.'); rec.stop(); alAire(false); const r = await fin; luz?.release?.(); luz = null; if (!r.blob.size) throw new Error('La grabación llegó vacía. Prueba de nuevo.'); return r; },
    suelta() { alAire(false); try { if (rec && rec.state !== 'inactive') { rec.onstop = null; rec.stop(); } } catch {} lz?.suelta(); lz = null; cam?.getTracks().forEach((t) => t.stop()); cam = null; stream = null; luz?.release?.(); luz = null; t0 = 0; },
  };
  return g;
}

// La pieza con pantalla: Grabar → (cámara en vivo) → Parar → escuchar o ver → Enviar → Recibido. Se arma una vez y conserva su estado entre repintadas.
// o: { h, ico, tipo, ejemplo, nombre: () => 'texto para el archivo', extra: () => ({ pieza, tipo }) | null, alRecibir }
export function creaGrabadora(o) {
  const { h, ico, tipo, ejemplo } = o, video = tipo === 'video', caja = h('div', { class: `gb gb-${tipo}` }); let st = 'lista', G = null, r = null, url = null, corre = null, error = '', hecho = null, tic = null, abiertos = false;
  const vivo = h('video', { class: 'gb-vivo', muted: true, playsinline: true, autoplay: true }); vivo.muted = true;
  const bota = () => { if (url) URL.revokeObjectURL(url); url = null; r = null; corre = null; };
  const falla = (t) => { clearInterval(tic); G?.suelta(); G = null; error = t; st = 'falla'; pinta(); };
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
    const vuelve = h('button', { type: 'button', class: 'gb-aj-vuelve', onclick: () => { A.brillo = 100; A.contraste = 100; br.pon(100); co.pon(100); cambia({ brillo: 100, contraste: 100 }); } }, 'Restablecer');
    function refleja() {
      const B = G?.ajustes() ?? A; Object.assign(A, B);
      if (G) { lente.s.value = G.lente(); mic.s.value = A.mic; if (mic.s.selectedIndex < 0) mic.s.value = ''; mic.s.disabled = st === 'grabando'; }
      camaras.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cam === A.camara))); espejo.setAttribute('aria-pressed', String(A.espejo));
      pantalla.classList.toggle('espejo', A.espejo);
      vivo.style.filter = G?.soloVista() && (A.brillo !== 100 || A.contraste !== 100) ? `brightness(${A.brillo / 100}) contrast(${A.contraste / 100})` : '';
      nota.textContent = G?.soloVista() ? 'Este navegador graba la cámara tal cual: el brillo y el contraste se ven acá, pero no quedan en el video.' : G?.brilloDeCamara() ? 'El brillo lo ajusta la cámara misma; el contraste, la grabación.' : 'Lo que ves es lo que se graba.';
      pantalla.classList.toggle('tal-cual', !!G?.soloVista()); if (G?.soloVista()) nota.textContent += ' La forma también es la de la cámara.';
    }
    const nodo = h('div', { class: 'gb-aj', role: 'group', 'aria-label': 'Ajustes de la cámara' }, equiposFila, h('div', { class: 'gb-aj-luz' }, br.nodo, co.nodo), h('div', { class: `gb-aj-par${esTelefono() ? '' : ' una'}` }, esTelefono() && camaras, espejo), h('div', { class: 'gb-aj-pie' }, nota, vuelve));
    refleja(); return { nodo, refleja, equipos };
  }
  async function abreCamara() { G = grabacion(tipo); const s = await G.abre(); if (video) { vivo.srcObject = s; vivo.play?.().catch(() => {}); panel.refleja(); panel.equipos(); } }
  async function mira() {   // abrir la cámara sin grabar, para dejarla a gusto antes
    if (ejemplo) return o.avisa?.('Modo Grabar: es un ejemplo, acá no se abre la cámara');
    bota(); error = ''; if (!puedeGrabar()) { st = 'sin'; return pinta(); }
    st = 'pidiendo'; abiertos = true; pinta(); try { await abreCamara(); } catch (e) { return falla(e.message); } st = 'mirando'; pinta();
  }
  function cierraCamara() { G?.suelta(); G = null; vivo.srcObject = null; st = 'lista'; pinta(); }
  async function parte() {
    if (ejemplo) return o.avisa?.('Modo Grabar: es un ejemplo, acá no se graba ni se sube nada');
    const yaAbierta = st === 'mirando' && G; bota(); error = ''; if (!puedeGrabar()) { st = 'sin'; return pinta(); }
    if (!yaAbierta) { st = 'pidiendo'; pinta(); }
    try { if (!yaAbierta) await abreCamara(); await G.empieza(); } catch (e) { return falla(e.message); }
    st = 'grabando'; pinta(); tic = setInterval(() => { const x = caja.querySelector('.reloj'); if (x) x.textContent = mmss(G?.segundos() ?? 0); if ((G?.segundos() ?? 0) >= (video ? 900 : 600)) corta(); }, 500);
  }
  async function corta() { clearInterval(tic); try { r = await G.para(); } catch (e) { return falla(e.message); } G.suelta(); G = null; vivo.srcObject = null; url = URL.createObjectURL(r.blob); st = 'oir'; pinta(); }
  async function envia() {
    if (!r) return; st = 'subiendo'; error = ''; pinta();
    corre ??= subida(r.blob, `${video ? 'video' : 'voz'}-${nombreDe(o.nombre?.() ?? 'hoy')}.${r.ext}`, o.extra?.() ?? null, (a, b) => { const p = caja.querySelector('progress'), s = caja.querySelector('.sube'); if (p) { p.max = b; p.value = a; } if (s) s.textContent = `Subiendo · ${mb(a)} de ${mb(b)}`; });
    try { const d = await corre(); hecho = { ...d, bytes: r.blob.size, seg: r.segundos, hora: ahora() }; bota(); st = 'recibido'; pinta(); o.alRecibir?.(hecho); } catch (e) { error = e.message; st = 'cortado'; pinta(); }
  }
  const b = (clase, texto, f) => h('button', { class: `boton ${clase}`, type: 'button', onclick: f }, texto), nombre = video ? 'Grabar video' : 'Grabar audio';
  function pinta() {
    caja.classList.toggle('grabando', st === 'grabando'); caja.classList.toggle('con-ajustes', video && abiertos && ['mirando', 'grabando'].includes(st)); caja.classList.toggle('en-camara', video && ['pidiendo', 'mirando', 'grabando'].includes(st)); if (video) reflejaForma(); const L = [];
    if (video && ['pidiendo', 'mirando', 'grabando'].includes(st)) {
      btnAj.setAttribute('aria-expanded', String(abiertos)); btnAj.disabled = st === 'pidiendo';
      pantalla.replaceChildren(...[vivo, st === 'grabando' && h('p', { class: 'gb-rec', role: 'status' }, h('i', { class: 'punto late' }), h('span', { class: 'reloj' }, mmss(G?.segundos() ?? 0))), btnAj].filter(Boolean));
      if (st !== 'grabando') L.push(forma, gira); if (abiertos && st !== 'pidiendo') { panel.refleja(); L.push(panel.nodo); }
    }
    if (st === 'lista') L.push(video && forma, b('', [h('i', { class: 'punto' }), nombre], parte), video && h('button', { type: 'button', class: 'gb-aj-abre', onclick: mira }, esTelefono() ? 'Ajustes de cámara: brillo, contraste, frontal o trasera' : 'Ver la cámara antes de grabar: brillo, cámara y micrófono'), h('p', { class: 'nota' }, ejemplo ? 'Modo Grabar: es un ejemplo.' : 'Se graba acá en el navegador y, al enviar, se sube al Mac.'));
    else if (st === 'pidiendo') L.push(h('p', { class: 'gb-msj' }, `Dale permiso ${video ? 'a la cámara' : 'al micrófono'}…`));
    else if (st === 'mirando') L.push(h('div', { class: 'gb-par' }, b('', [h('i', { class: 'punto' }), 'Grabar'], parte), b('suave', 'Cerrar cámara', cierraCamara)));
    else if (st === 'grabando') L.push(!video && h('p', { class: 'gb-rec', role: 'status' }, h('i', { class: 'punto late' }), h('span', { class: 'reloj' }, mmss(G?.segundos() ?? 0)), 'Grabando'), b('para', 'Parar', corta));
    else if (st === 'oir') L.push(video ? h('video', { class: 'gb-ver', controls: true, playsinline: true, src: url }) : h('audio', { controls: true, src: url }), h('p', { class: 'menor' }, `${mmss(r.segundos)} grabados, ${mb(r.blob.size)}. ${video ? 'Míralo' : 'Escúchalo'} antes de enviar.`), h('div', { class: 'gb-par' }, b('', 'Enviar al Mac', envia), b('suave', 'Repetir', parte)));
    else if (st === 'subiendo') L.push(h('p', { class: 'sube', role: 'status' }, 'Subiendo…'), h('progress', { max: 1, value: 0 }), h('p', { class: 'nota' }, 'No cierres esta página.'));
    else if (st === 'cortado') L.push(h('p', { class: 'mal', role: 'alert' }, error), h('div', { class: 'gb-par' }, b('', 'Reintentar', envia), b('suave', 'Grabar de nuevo', parte)), h('p', { class: 'nota' }, 'Tu grabación sigue acá: no hay que hacerla de nuevo.'));
    else if (st === 'recibido') L.push(h('p', { class: 'gb-ok', role: 'status' }, ico('visto'), h('b', null, 'Recibido'), h('span', null, [hecho.hora, hecho.seg ? mmss(hecho.seg) : null, mb(hecho.bytes)].filter(Boolean).join(' · '))), h('p', { class: 'nota' }, 'Llegó al Mac. Todavía nadie lo procesa: te aviso cuando esté.'), b('suave', 'Grabar otra', parte));
    else if (st === 'sin') L.push(h('p', { class: 'mal' }, 'Este navegador no deja grabar acá. Usa «Subir archivo».'));
    else L.push(h('p', { class: 'mal', role: 'alert' }, error), b('', [h('i', { class: 'punto' }), nombre], parte));
    const N = L.filter(Boolean); caja.replaceChildren(...(caja.classList.contains('en-camara') ? [pantalla, h('div', { class: 'gb-lado' }, N)] : N)); if (vivo.srcObject && vivo.isConnected) vivo.play?.().catch(() => {});   // moverlo en la página lo pausa
  }
  pinta();
  return { nodo: caja, ocupada: () => ['grabando', 'pidiendo', 'subiendo'].includes(st), deja: () => { clearInterval(tic); G?.suelta(); G = null; vivo.srcObject = null; if (st !== 'subiendo') { bota(); st = 'lista'; pinta(); } } };
}

// Subir archivos sueltos (fotos, videos, audios, PDF) con su avance, en fila.
export function creaSubidor({ h, ejemplo, avisa, alRecibir }) {
  const lista = h('ul', { class: 'gb-lista', 'aria-live': 'polite' }), elige = h('input', { type: 'file', multiple: true, hidden: true }), cola = []; let andando = false;
  async function corre() { if (andando) return; andando = true; while (cola.length) { const t = cola.shift(); try { const d = await t.sube(); t.s.className = 'bien'; t.s.textContent = `Recibido ${ahora()}${d.ancho ? ` · ${d.ancho}×${d.alto}` : ''}`; t.p.remove(); alRecibir?.(); } catch (e) { t.s.className = 'mal'; t.s.textContent = e.message; t.p.remove(); } } andando = false; }
  elige.addEventListener('change', () => { for (const a of elige.files) { const s = h('span', null, `En la fila · ${mb(a.size)}`), p = h('progress', { max: a.size || 1, value: 0 }), li = h('li', null, h('b', null, a.name), s, p); lista.prepend(li); if (!a.size || a.size > TOPE) { s.className = 'mal'; s.textContent = a.size ? 'Pesa más de 1,2 GB.' : 'Llegó vacío.'; p.remove(); continue; } cola.push({ s, p, sube: subida(a, a.name, null, (x, y) => { p.max = y; p.value = x; s.textContent = `Subiendo · ${mb(x)} de ${mb(y)}`; }) }); } elige.value = ''; corre(); });
  return { lista, elige, abre: () => (ejemplo ? avisa?.('Modo Grabar: es un ejemplo, acá no se sube nada') : elige.click()), ocupada: () => andando };
}
