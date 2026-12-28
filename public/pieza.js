// Mi oficina · la pieza abierta. Cada tarjeta abre su objeto (guion, video, ganchos, interesado o idea) encima de la pantalla, con sus botones.
// Ahí mismo se graba la voz (micrófono del navegador) o se abre la cámara del teléfono, y se sube solo por el camino de /api/subir.
// Todo texto del servidor entra como texto, nunca como HTML. En Modo Grabar solo hay ejemplos inventados: no se pide micrófono, cámara ni datos.
const PEDAZO = 16 * 1024 * 1024, TOPE = 1200 * 1024 * 1024,   // el tope de verdad lo pone subidas.mjs; si es menor, su mensaje es el que se muestra
  DICHO = { dale: 'Dale', cambiar: 'Cambiar', despues: 'Después' };
const mb = (n) => `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace('.', ',')} MB`, mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, duerme = (ms) => new Promise((r) => setTimeout(r, ms));
const nuevoId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
const nombreDe = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'pieza';
const ahora = () => new Date().toTimeString().slice(0, 5);

// Sube en pedazos y en orden, igual que /subir.html, diciendo para qué tarjeta es. La función que devuelve se puede llamar de nuevo: sigue desde donde quedó.
function subida(cuerpo, nombre, pieza, tipo, alAvance) {
  const t = { id: nuevoId(), desde: 0 };
  const pedazo = () => new Promise((ok, mal) => { const x = new XMLHttpRequest(), fin = Math.min(t.desde + PEDAZO, cuerpo.size), q = new URLSearchParams({ id: t.id, nombre, total: cuerpo.size, desde: t.desde, pieza, tipo }); x.open('PUT', `/api/subir?${q}`); x.timeout = 300000; x.setRequestHeader('Content-Type', 'application/octet-stream'); x.upload.onprogress = (e) => alAvance(t.desde + e.loaded, cuerpo.size); x.onload = () => { let d = {}; try { d = JSON.parse(x.responseText); } catch {} ok({ codigo: x.status, d }); }; x.onerror = x.ontimeout = () => mal(new Error('señal')); x.send(cuerpo.slice(t.desde, fin)); });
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

// ---------- ejemplos inventados para el Modo Grabar
const EJ_GUION = ['¿Cómo se ordena una semana que parte desordenada?', 'Anota todo en un solo lugar.', 'Elige tres cosas, no diez.', 'Lo demás, que espere.', '¿Qué sacarías tú de tu lista?'];
const EJEMPLO = {
  grabar: { tipo: 'reel', etiqueta: 'Reel del jueves, 21:00', titulo: 'Una semana ordenada', estado: 'Falta tu voz', frases: EJ_GUION, consejo: 'Un solo audio, con 2 segundos entre cada frase.', graba: { voz: true, video: false }, storyboards: 0, pregunta: '¿Lo grabas hoy?' },
  ver: { tipo: 'reel', etiqueta: 'Reel del viernes, 09:00', titulo: 'Tres cosas, no diez', estado: 'Falta tu sí', video: true, portada: true, pie: 'Texto de ejemplo: así se ve el pie que acompaña al video. ¿Qué sacarías tú de tu lista?', pregunta: '¿Va?' },
  liberar: { tipo: 'reel', etiqueta: 'Reel del sábado, 21:00', titulo: 'Lo demás, que espere', estado: 'Listo', video: true, portada: true, pie: 'Texto de ejemplo del pie.', prueba: 'ejemplo' },
  listo: { tipo: 'reel', etiqueta: 'Reel del domingo, 09:00', titulo: 'Un solo lugar', estado: 'Listo', video: true, portada: true, pie: 'Texto de ejemplo del pie.' },
  ganchos: { tipo: 'reel', etiqueta: 'Reel del lunes, 09:00', titulo: 'La lista infinita', estado: 'Falta tu sí', opciones: [{ t: '¿Qué harías con una hora más al día?', d: '' }, { t: '¿Por qué NO partir por lo más difícil?', d: 'El favorito del equipo' }, { t: '¿Cuánto te cuesta decir que sí a todo?', d: '' }], pregunta: '¿Cuál te tinca?' },
  interesado: { tipo: 'interesado', etiqueta: 'Interesado', titulo: 'Interesado 1', quien: 'Dueña de una agencia chica, según su perfil', detalle: 'Respondió el saludo. Quiere ordenar sus cotizaciones', falta: 'Le toca un audio tuyo', frases: ['¡Hola! Soy yo, el de los reels.', 'Leí lo que me contaste de tus cotizaciones.', '¿Te tinca que lo veamos en una llamada corta?'], consejo: 'Tono cómplice, sin apuro.', graba: { voz: true, video: false }, pregunta: '¿Le grabas el audio?', leidoQuien: true, leidoAudios: true },
  idea: { tipo: 'idea', etiqueta: 'Idea nueva', titulo: 'Carrusel de cinco pasos', texto: ['Una idea de ejemplo: cinco láminas, una por paso.', 'Sin datos reales.'], pregunta: '¿La pasamos a producción?' },
  sin: { tipo: 'reel', etiqueta: 'Reel del martes, 21:00', titulo: 'Sin carpeta', estado: 'Falta tu sí', motivo: 'es un ejemplo', pregunta: '¿Va?' },
};
const EJ_HOY = [{ id: 'ej-grabar', etiqueta: 'Reel del jueves, 21:00', titulo: 'Una semana ordenada', que: 'voz', frases: 5, primera: EJ_GUION[0] }, { id: 'ej-camara', etiqueta: 'Reel del viernes, 09:00', titulo: 'Tres cosas, no diez', que: 'video', frases: 4, primera: 'Elige tres cosas, no diez.' }];
const EJ_RECIBIDO = { ok: true, items: [{ hora: '10:12', tipo: 'voz', que: 'Reel del jueves, 21:00: Una semana ordenada', tarjeta: '', bytes: 412000, segundos: 24, ancho: 0, alto: 0 }, { hora: '09:40', tipo: 'video', que: 'Reel del viernes, 09:00: Tres cosas, no diez', tarjeta: '', bytes: 86000000, segundos: 31, ancho: 1080, alto: 1920 }] };

export function creaPieza({ h, ico, cara, cab, avisa, manda, trae, estado, alCambiar, GRABAR }) {
  const raiz = document.getElementById('pieza'), modo = () => avisa('Modo Grabar: es un ejemplo, acá no se graba, sube ni anota nada'); let A = null;   // la pieza abierta
  const partes = () => [A?.voz, A?.cam].filter(Boolean), ocupada = () => partes().some((p) => p.ocupada());
  addEventListener('beforeunload', (e) => { if (ocupada()) e.preventDefault(); });
  addEventListener('keydown', (e) => { if (A && e.key === 'Escape') { e.stopPropagation(); cierra(); } }, true);
  addEventListener('hashchange', () => { if (A && !ocupada()) cierra(); });
  raiz.addEventListener('click', (e) => { if (e.target === raiz) cierra(); });

  // ---------- grabar la voz acá mismo
  function grabadora(o) {
    const caja = h('div', { class: 'pz-graba fija', id: 'pz-voz' }), elige = h('input', { type: 'file', accept: 'audio/*', hidden: true }); let st = 'lista', stream = null, rec = null, trozos = [], blob = null, url = null, ext = 'm4a', t0 = 0, tic = null, seg = 0, corre = null, luz = null, error = '', hecho = null;
    const suelta = () => { clearInterval(tic); stream?.getTracks().forEach((t) => t.stop()); stream = null; luz?.release?.(); luz = null; }, bota = () => { if (url) URL.revokeObjectURL(url); url = null; blob = null; corre = null; };
    const falla = (texto) => { suelta(); error = texto; st = 'falla'; pinta(); };
    async function parte() {
      if (GRABAR) return modo(); bota(); error = '';
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { st = 'sin'; return pinta(); }
      st = 'pidiendo'; pinta();
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } }); } catch (e) { return falla(e?.name === 'NotAllowedError' ? 'El navegador no tiene permiso para el micrófono. Toca «Grabar voz» de nuevo y elige Permitir.' : 'No pude abrir el micrófono.'); }
      if (!A || A.o !== o) return suelta();
      const T = [['audio/mp4', 'm4a'], ['audio/webm;codecs=opus', 'webm'], ['audio/webm', 'webm'], ['audio/ogg;codecs=opus', 'ogg']].find(([m]) => MediaRecorder.isTypeSupported?.(m)); trozos = [];
      try { rec = new MediaRecorder(stream, T ? { mimeType: T[0], audioBitsPerSecond: 128000 } : undefined); } catch { try { rec = new MediaRecorder(stream); } catch { return falla('Este navegador no pudo empezar a grabar.'); } }
      rec.ondataavailable = (e) => { if (e.data?.size) trozos.push(e.data); };
      rec.onstop = () => { const tipo = rec.mimeType || T?.[0] || 'audio/mp4'; suelta(); blob = new Blob(trozos, { type: tipo }); trozos = []; ext = /webm/.test(tipo) ? 'webm' : /ogg/.test(tipo) ? 'ogg' : 'm4a'; if (!blob.size) return falla('La grabación llegó vacía. Prueba de nuevo.'); url = URL.createObjectURL(blob); st = 'oir'; pinta(); };
      rec.onerror = () => falla('Se cortó la grabación. Prueba de nuevo.');
      rec.start(1000); t0 = Date.now(); seg = 0; st = 'grabando'; navigator.wakeLock?.request('screen').then((w) => { if (st === 'grabando') luz = w; else w.release(); }).catch(() => {});
      tic = setInterval(() => { seg = Math.round((Date.now() - t0) / 1000); const r = caja.querySelector('.reloj'); if (r) r.textContent = mmss(seg); if (seg >= 600) corta(); }, 500); pinta();
    }
    function corta() { seg = Math.max(1, Math.round((Date.now() - t0) / 1000)); clearInterval(tic); try { if (rec && rec.state !== 'inactive') rec.stop(); else suelta(); } catch { falla('Se cortó la grabación. Prueba de nuevo.'); } }
    async function envia() {
      if (GRABAR) return modo(); if (!blob) return; st = 'subiendo'; error = ''; pinta(); corre ??= subida(blob, `voz-${nombreDe(o.titulo)}.${ext}`, o.id, 'voz', (a, b) => { const p = caja.querySelector('progress'), s = caja.querySelector('.sube'); if (p) { p.max = b; p.value = a; } if (s) s.textContent = `Subiendo · ${mb(a)} de ${mb(b)}`; });
      try { await corre(); hecho = { bytes: blob.size, seg, hora: ahora() }; bota(); st = 'recibido'; pinta(); recibidos(true); } catch (e) { error = e.message; st = 'cortado'; pinta(); }
    }
    elige.addEventListener('change', () => { const f = elige.files?.[0]; elige.value = ''; if (!f) return; const x = (f.name.match(/\.(m4a|mp3|wav|webm|ogg)$/i) ?? [])[1]?.toLowerCase() ?? (/mp4|m4a|aac/.test(f.type) ? 'm4a' : /mpeg/.test(f.type) ? 'mp3' : /wav/.test(f.type) ? 'wav' : null); if (!x || !f.size || f.size > TOPE) return falla(!f.size ? 'Ese audio llegó vacío.' : 'Ese archivo no es un audio que pueda recibir.'); bota(); blob = f; ext = x; seg = 0; url = URL.createObjectURL(f); st = 'oir'; pinta(); });
    const b = (clase, texto, f, extra) => h('button', { class: `boton ${clase}`, type: 'button', onclick: f, ...extra }, texto), otro = () => h('p', { class: 'pz-otro' }, h('span', { class: 'nota' }, 'Al enviar, se sube solo al Mac.'), h('button', { class: 'pz-link', type: 'button', onclick: () => (GRABAR ? modo() : elige.click()) }, 'Elegir un audio'));
    function pinta() {
      A?.nodo?.classList.toggle('grabando', st === 'grabando' || st === 'pidiendo'); const L = [];
      if (st === 'lista') L.push(b('', [h('i', { class: 'punto' }), 'Grabar voz'], parte), otro());
      else if (st === 'pidiendo') L.push(h('p', { class: 'pz-rec' }, 'Dale permiso al micrófono…'));
      else if (st === 'grabando') L.push(h('p', { class: 'pz-rec', role: 'status' }, h('i', { class: 'punto late' }), h('span', { class: 'reloj' }, mmss(seg)), 'Grabando'), b('para', 'Parar', corta));
      else if (st === 'oir') L.push(h('audio', { controls: true, preload: 'metadata', src: url }), seg ? h('p', { class: 'menor' }, `${mmss(seg)} grabados. Escúchalo antes de enviar.`) : null, h('div', { class: 'pz-par' }, b('', 'Enviar', envia), b('suave', 'Repetir', parte)));
      else if (st === 'subiendo') L.push(h('p', { class: 'sube', role: 'status' }, 'Subiendo…'), h('progress', { max: 1, value: 0 }), h('p', { class: 'nota' }, 'No cierres esta página.'));
      else if (st === 'cortado') L.push(h('p', { class: 'mal', role: 'alert' }, error), h('div', { class: 'pz-par' }, b('', 'Reintentar', envia), b('suave', 'Grabar de nuevo', parte)), h('p', { class: 'nota' }, 'Tu grabación sigue acá: no hay que hacerla de nuevo.'));
      else if (st === 'recibido') L.push(h('p', { class: 'pz-ok', role: 'status' }, ico('visto'), h('b', null, 'Recibido'), h('span', null, `${hecho.hora}${hecho.seg ? ` · ${mmss(hecho.seg)}` : ''} · ${mb(hecho.bytes)}`)), h('p', { class: 'nota' }, 'Llegó al Mac. El reel todavía no está hecho: te aviso cuando lo esté.'), b('suave', 'Grabar otra toma', parte));
      else if (st === 'sin') L.push(h('p', { class: 'mal' }, 'Este navegador no deja grabar acá.'), b('linea', 'Elegir un audio ya grabado', () => elige.click()));
      else L.push(h('p', { class: 'mal', role: 'alert' }, error), b('', [h('i', { class: 'punto' }), 'Grabar voz'], parte), otro());
      caja.replaceChildren(elige, ...L.filter(Boolean));
    }
    pinta(); return { nodo: caja, ocupada: () => ['grabando', 'pidiendo', 'subiendo'].includes(st), deja: () => { suelta(); try { if (rec && rec.state !== 'inactive') { rec.onstop = null; rec.stop(); } } catch {} bota(); } };
  }

  // ---------- grabarse con la cámara del teléfono (la de la página pierde calidad) y subir el archivo al volver
  function camara(o) {
    const caja = h('div', { class: 'pz-graba', id: 'pz-video' }), cam = h('input', { type: 'file', accept: 'video/*', capture: 'user', hidden: true }), gal = h('input', { type: 'file', accept: 'video/*', hidden: true }); let st = 'lista', a = null, corre = null, error = '', hecho = null, luz = null;
    async function envia() {
      st = 'subiendo'; error = ''; pinta(); navigator.wakeLock?.request('screen').then((w) => { if (st === 'subiendo') luz = w; else w.release(); }).catch(() => {});
      corre ??= subida(a.f, `video-${nombreDe(o.titulo)}.${a.ext}`, o.id, 'video', (x, y) => { const p = caja.querySelector('progress'), s = caja.querySelector('.sube'); if (p) { p.max = y; p.value = x; } if (s) s.textContent = `Subiendo · ${mb(x)} de ${mb(y)}`; });
      try { const d = await corre(); hecho = { ...d, bytes: a.f.size, hora: ahora() }; a = null; corre = null; st = 'recibido'; pinta(); recibidos(true); } catch (e) { error = e.message; st = 'cortado'; pinta(); } finally { luz?.release?.(); luz = null; }
    }
    const llega = (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const ext = (f.name.match(/\.(mov|mp4|m4v|webm)$/i) ?? [])[1]?.toLowerCase() ?? (/quicktime/.test(f.type) ? 'mov' : /mp4/.test(f.type) ? 'mp4' : null); a = null; corre = null;
      if (!f.size || !ext || f.size > TOPE) { error = !f.size ? 'El video llegó vacío. Elígelo de nuevo.' : f.size > TOPE ? 'Pesa más de 1,2 GB. Avísame por el chat y vemos cómo traerlo.' : 'Ese archivo no es un video que pueda recibir.'; st = 'falla'; return pinta(); } a = { f, ext }; envia(); };
    cam.addEventListener('change', llega); gal.addEventListener('change', llega);
    const b = (clase, texto, f) => h('button', { class: `boton ${clase}`, type: 'button', onclick: f }, texto), abre = (x) => () => (GRABAR ? modo() : x.click());
    function pinta() {
      const L = [], botones = () => h('div', { class: 'pz-par' }, b('', 'Grabarme', abre(cam)), b('linea', 'Elegir uno ya grabado', abre(gal)));
      if (st === 'lista') L.push(botones(), h('p', { class: 'nota' }, 'Se abre la cámara de tu teléfono. Al volver, el video se sube solo al Mac.'));
      else if (st === 'subiendo') L.push(h('p', { class: 'sube', role: 'status' }, 'Subiendo…'), h('progress', { max: 1, value: 0 }), h('p', { class: 'nota' }, 'No cierres esta página ni bloquees el teléfono.'));
      else if (st === 'cortado') L.push(h('p', { class: 'mal', role: 'alert' }, error), h('div', { class: 'pz-par' }, b('', 'Reintentar', envia), b('suave', 'Elegir otro', () => { a = null; corre = null; st = 'lista'; pinta(); })), h('p', { class: 'nota' }, 'Tu video sigue acá: no hay que grabarlo de nuevo. Sigue desde donde quedó.'));
      else if (st === 'recibido') { const chico = hecho.ancho && Math.min(hecho.ancho, hecho.alto) < 1080; L.push(h('p', { class: 'pz-ok', role: 'status' }, ico('visto'), h('b', null, 'Recibido'), h('span', null, [hecho.hora, hecho.ancho ? `${hecho.ancho}×${hecho.alto}` : null, hecho.segundos ? mmss(hecho.segundos) : null, mb(hecho.bytes)].filter(Boolean).join(' · '))), chico ? h('p', { class: 'clave' }, 'Llegó en menos de 1080. Para más calidad, grábalo con la app Cámara y súbelo con «Elegir uno ya grabado».') : null, h('p', { class: 'nota' }, 'Llegó al Mac. El reel todavía no está hecho: te aviso cuando lo esté.'), botones()); }
      else L.push(h('p', { class: 'mal', role: 'alert' }, error), botones());
      caja.replaceChildren(cam, gal, ...L.filter(Boolean));
    }
    pinta(); return { nodo: caja, ocupada: () => st === 'subiendo', deja: () => { a = null; corre = null; } };
  }

  // ---------- la pieza: qué se ve según lo que trae
  const medio = (o, tipo, n) => `/api/pieza/medio?id=${encodeURIComponent(o.id)}&tipo=${tipo}${n ? `&n=${n}` : ''}`, tit = (t, menor) => h('div', { class: 'pz-tit' }, h('span', { class: 'px' }, t), menor && h('span', { class: 'menor' }, menor));
  function cuerpo(o) {
    const L = [], seg = o.frases?.length ? Math.round(o.frases.join(' ').split(/\s+/).length / 2.65) : 0, ej = !!o.ejemplo, suelta = o.tipo === 'reel' && !o.enlazada && !ej;   // suelta: sin carpeta cierta no hay guion que leer, así que tampoco se ofrece grabar
    if (suelta) o = { ...o, graba: null };
    if (suelta) L.push(h('div', { class: 'pz-aviso' }, h('b', null, 'Sin pieza enlazada'), h('p', null, `No encontré su carpeta con certeza: ${o.motivo || 'sin leer'}.`), h('p', { class: 'menor' }, 'No muestro otra en su lugar. Avísame por el chat y la enlazo.')));
    if (o.tipo === 'interesado') L.push(h('section', { class: 'pz-sec' }, tit('Quién es'), h('p', { class: 'pz-quien' }, o.quien || (o.leidoQuien ? 'Sin datos anotados de quién es.' : 'Quién es: sin leer.')), tit('Qué pidió'), h('p', null, o.detalle || 'Sin leer.'), o.falta && h('p', { class: 'falta' }, o.falta)));
    if (o.tipo === 'idea') L.push(h('section', { class: 'pz-sec pz-idea' }, tit('La idea', o.detalle), o.texto?.length ? o.texto.map((p) => h('p', null, p)) : h('p', { class: 'vacio' }, 'Texto de la idea: sin leer.'), o.falta && h('p', { class: 'falta' }, o.falta)));
    if (o.video) { A.video ??= ej ? h('div', { class: 'pz-video ej' }, cara('productor', null), h('span', null, 'Acá va el video')) : h('div', { class: 'pz-video' }, h('video', { controls: true, playsinline: true, preload: 'metadata', src: medio(o, 'video'), poster: o.portada ? medio(o, 'portada') : null, onloadedmetadata: (e) => e.target.classList.toggle('ancho', e.target.videoWidth > e.target.videoHeight), onerror: () => { A?.video?.replaceChildren(h('p', { class: 'vacio' }, 'No pude cargar el video. Cierra y abre de nuevo.')); } })); L.push(A.video, o.pesado && h('p', { class: 'nota' }, 'Es el video completo: puede demorar en partir.')); }
    if (o.prueba) L.push(h('div', { class: 'pz-sec' }, ej ? h('button', { class: 'boton', type: 'button', onclick: modo }, 'Abrir en Instagram') : h('a', { class: 'boton', href: o.prueba, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir en Instagram'), h('p', { class: 'nota' }, 'Está subido de prueba. Lo liberas tú en Instagram: desde acá no se publica nada.')));
    else if (o.vista === 'listo') L.push(h('p', { class: 'nota' }, 'Terminado y programado. Todavía no hay enlace de prueba anotado.'));
    if (o.opciones?.length) L.push(h('section', { class: 'pz-sec' }, tit('Ganchos', 'Toca uno y después «Dale»'), h('div', { class: 'opciones' }, o.opciones.map((x, i) => h('button', { type: 'button', 'aria-pressed': String(A.elegida === i), onclick: () => { A.elegida = A.elegida === i ? null : i; pinta(); } }, h('span', { class: 'caja', 'aria-hidden': 'true' }, A.elegida === i ? ico('visto') : null), h('span', null, x.t, x.d && h('small', null, x.d)))))));
    if (o.frases?.length) L.push(h('section', { class: 'pz-sec' }, tit(o.tipo === 'interesado' ? 'Su audio' : 'Guion', `${o.frases.length} frases, unos ${seg} segundos`), o.consejo && (([uno, ...mas]) => (mas.length ? h('details', { class: 'pz-consejo', open: A.tips ? true : null, ontoggle: (e) => { A.tips = e.currentTarget.open; } }, h('summary', null, uno, h('small', null, `y ${mas.length} más`)), mas.map((x) => h('p', null, x))) : h('p', { class: 'pz-consejo' }, uno)))(o.consejo.split('\n')), h('ol', { class: 'pz-guion' }, o.frases.map((f, i) => h('li', { class: i === A.voy ? 'es' : i < A.voy ? 'ya' : null, onclick: (e) => { A.voy = A.voy === i ? i + 1 : i; [...e.currentTarget.parentNode.children].forEach((li, k) => { li.className = k === A.voy ? 'es' : k < A.voy ? 'ya' : ''; }); } }, h('span', { class: 'n' }, String(i + 1)), h('span', null, o.aCamara?.includes(i + 1) && h('em', null, 'A cámara'), f))))));
    else if (o.graba?.voz) L.push(h('p', { class: 'vacio' }, o.tipo === 'interesado' ? (o.leidoAudios ? 'Todavía no hay guion escrito para esta persona.' : 'Guion del audio: sin leer.') : 'Esta pieza no trae frases para leer.'));
    if (o.graba?.voz) { A.voz ??= grabadora(o); L.push(A.voz.nodo); }
    if (o.graba?.video) { A.cam ??= camara(o); A.cam.nodo.classList.toggle('fija', !o.graba.voz); L.push(h('section', { class: 'pz-sec' }, tit('Tu cara'), o.nota && h('p', { class: 'pz-consejo' }, o.nota)), A.cam.nodo); }
    if (o.storyboards) L.push(h('section', { class: 'pz-sec' }, tit('Storyboard'), Array.from({ length: o.storyboards }, (_, i) => h('img', { class: 'pz-story', src: medio(o, 'storyboard', i + 1), alt: `Storyboard, hoja ${i + 1}`, loading: 'lazy' }))));
    if (o.pie || (o.portada && !ej)) L.push(h('section', { class: 'pz-sec' }, tit(o.portada ? 'Portada y pie' : 'Pie'), h('div', { class: o.portada && !ej ? 'pz-dos' : null }, o.portada && !ej && h('img', { class: 'pz-portada', src: medio(o, 'portada'), alt: 'Portada', loading: 'lazy' }), h('p', null, o.pie || 'Pie: sin leer.'))));
    if (!L.filter(Boolean).length) L.push(h('p', { class: 'vacio' }, 'Esta pieza todavía no tiene nada para mostrar.'));
    return L;
  }
  async function decide(o, decision, comentario) {
    if (o.ejemplo) return modo(); A.espera = true; pinta();
    try { await manda(o.id, decision, comentario ?? ''); const id = o.id; cierra(true); await trae(true); avisa(`Anotado: ${DICHO[decision]}`, h('button', { type: 'button', onclick: async () => { try { await manda(id, 'deshacer'); await trae(true); avisa('Listo, lo deshice'); } catch (e) { avisa(e.message); } } }, 'Deshacer')); }
    catch (e) { if (A) { A.espera = false; pinta(); } avisa(`${e.message}. Prueba de nuevo.`); }
  }
  function pie(o) {
    if (!o.decide) return null; if (o.decidido) return h('footer', { class: 'pz-pie pz-dicho' }, h('p', { class: 'ya' }, `Dijiste: ${DICHO[o.decidido.decision] ?? o.decidido.decision}, ${o.decidido.hora}`), h('button', { class: 'pz-link', type: 'button', disabled: A.espera, onclick: async () => { if (o.ejemplo) return modo(); A.espera = true; try { await manda(o.id, 'deshacer'); cierra(true); await trae(true); avisa('Listo, lo deshice'); } catch (e) { if (A) A.espera = false; avisa(`${e.message}. Prueba de nuevo.`); } } }, 'Deshacer'));
    const b = (clase, texto, f) => h('button', { class: `boton ${clase}`, type: 'button', disabled: A.espera, onclick: f }, texto);
    if (A.escribe != null) { const t = h('textarea', { id: 'pz-cambio', maxlength: 500, placeholder: 'Tipo: «más corto» o «mejor el jueves»' }); t.value = A.escribe; t.addEventListener('input', () => { A.escribe = t.value; }); return h('footer', { class: 'pz-pie' }, h('label', { for: 'pz-cambio' }, '¿Qué cambiamos?'), t, h('div', { class: 'pz-par' }, b('', 'Anotar el cambio', () => (t.value.trim() ? decide(o, 'cambiar', t.value) : (t.focus(), avisa('Cuéntame qué cambiamos')))), b('suave', 'Volver', () => { A.escribe = null; pinta(); }))); }
    const dale = () => { if (!o.opciones?.length) return decide(o, 'dale', ''); if (A.elegida == null) return avisa('Toca el gancho que más te guste'); decide(o, 'dale', `Elige: ${A.elegida + 1}. ${o.opciones[A.elegida].t}`.slice(0, 590)); };
    return h('footer', { class: 'pz-pie' }, o.pregunta && h('p', { class: 'preg' }, o.pregunta), h('div', { class: 'pz-tres' }, b('', 'Dale', dale), b('linea', 'Cambiar', () => { A.escribe = ''; pinta(); document.getElementById('pz-cambio')?.focus(); }), b('suave', 'Después', () => decide(o, 'despues', ''))));
  }
  function pinta(foco) {
    const o = A.o, y = A.nodo?.querySelector('.pz-cuerpo')?.scrollTop ?? 0, texto = document.activeElement?.id === 'pz-cambio';
    const cabeza = h('header', { class: 'pz-cab' }, h('div', null, o && h('p', { class: 'etq' }, o.etiqueta, o.ejemplo && ' · ejemplo'), h('h2', { id: 'pz-titulo' }, o ? o.titulo : A.titulo ?? 'Abriendo…'), o?.estado && h('p', { class: 'pz-estado' }, o.estado)), h('button', { class: 'cierra', type: 'button', 'aria-label': 'Cerrar', onclick: () => cierra() }, ico('cruz')));
    const medio2 = h('div', { class: 'pz-cuerpo' }, o ? cuerpo(o) : h('p', { class: A.error ? 'vacio' : 'cargando' }, A.error ?? 'Abriendo…'));
    const nuevo = h('div', { class: `pz${A.nodo?.classList.contains('grabando') ? ' grabando' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pz-titulo' }, cabeza, medio2, o && pie(o)); if (A.nodo) nuevo.style.animation = 'none';
    A.nodo = nuevo; raiz.replaceChildren(nuevo); raiz.hidden = false; medio2.scrollTop = y; if (texto) document.getElementById('pz-cambio')?.focus();
    if (foco) requestAnimationFrame(() => document.getElementById(foco === 'video' ? 'pz-video' : 'pz-voz')?.scrollIntoView({ block: 'end' }));
  }
  function ejemplo(id) { const v = estado()?.piezas?.items?.[id]?.vista ?? (id === 'ej-camara' ? 'camara' : 'grabar'), o = v === 'camara' ? { ...EJEMPLO.grabar, etiqueta: EJ_HOY[1].etiqueta, titulo: EJ_HOY[1].titulo, estado: 'Falta tu cara', graba: { voz: false, video: true }, nota: 'A cámara, con luz de frente y el lente a la altura de los ojos.' } : EJEMPLO[v] ?? EJEMPLO.grabar; return { ...o, id: 'ejemplo', vista: v, enlazada: v !== 'sin', decide: !!o.pregunta, ejemplo: true }; }
  async function abre(id, foco, titulo) {
    if (A) { if (ocupada()) return avisa('Primero termina de grabar o de subir'); cierra(true); }
    const mia = A = { id, titulo, voy: -1, elegida: null, escribe: null }; document.body.style.overflow = 'hidden'; pinta();
    if (GRABAR) mia.o = ejemplo(id);
    else { try { const r = await fetch(`/api/pieza?id=${encodeURIComponent(id)}`, { cache: 'no-store' }); if (r.status === 401) return location.replace('/entrar'); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? 'No pude abrirla'); mia.o = await r.json(); } catch (e) { if (A === mia) { mia.error = `${e.message ?? 'No pude abrirla'}. Ciérrala y prueba de nuevo.`; pinta(); } return; } }
    if (A !== mia) return; pinta(foco); mia.nodo.querySelector('.cierra')?.focus({ preventScroll: true });
  }
  function cierra(ya) {
    if (!A) return; if (!ya && ocupada()) return avisa('Primero termina de grabar o de subir');
    partes().forEach((p) => p.deja()); A.nodo?.querySelector('video')?.pause?.(); A = null; raiz.hidden = true; raiz.replaceChildren(); if (!document.getElementById('lector') || document.getElementById('lector').hidden) document.body.style.overflow = '';
  }

  // ---------- enganchar las tarjetas de la página
  const de = (id) => estado()?.piezas?.items?.[id], ROTULO = { ganchos: 'Ver los ganchos', liberar: 'Ver el video', listo: 'Ver el video', interesado: 'Ver quién es y su audio', idea: 'Ver la idea', sin: 'Sin pieza enlazada' };
  const rotulo = (p) => ROTULO[p.vista] ?? (p.vista === 'grabar' ? (p.graba === 'video' ? 'Ver qué grabar' : p.guion ? 'Ver el guion y grabar' : 'Grabar') : p.video ? 'Ver el video' : 'Ver la pieza');
  // una tarjeta del mazo: toda la parte de arriba se toca, y un botón dice qué abre
  // soloBoton: en el turno, tocar la card no abre nada (se arrastra y la pieza quedaría detrás del modal); la abre el botón
  function engancha(art, c, soloBoton) {
    const p = de(c.id); if (!p) return; const b = h('button', { class: `pz-abre${p.enlazada ? '' : ' sin'}`, type: 'button', onclick: (e) => { e.stopPropagation(); abre(c.id, null, c.titulo); } }, h('span', null, rotulo(p)), ico('flecha'));
    (art.querySelector('.preg, .mz-preg') ?? art.querySelector('.botonera, .escribe'))?.before(b); if (soloBoton) return; art.classList.add('toca');
    art.addEventListener('click', (e) => { if (!e.target.closest('button, a, textarea, input, label, .opciones, .escribe, .botonera')) abre(c.id, null, c.titulo); });
  }
  // cualquier otro nodo que representa una pieza (un espacio de la semana, una persona de la lista)
  function toca(nodo, id, titulo) {
    const p = id && de(id); if (!p) return nodo; nodo.classList.add('toca'); nodo.setAttribute('role', 'button'); nodo.tabIndex = 0; nodo.setAttribute('aria-label', `${titulo}: abrir`); if (!p.enlazada) nodo.append(h('small', { class: 'pz-sin' }, 'Sin pieza enlazada'));
    const va = () => abre(id, null, titulo); nodo.addEventListener('click', va); nodo.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); va(); } }); return nodo;
  }
  const espacio = (d, s, nodo) => toca(nodo, estado()?.piezas?.porSlot?.[`${d.fecha} ${s.hora}`], s.titulo);
  const botones = (id, que, titulo, primero) => [que.includes('voz') && h('button', { class: `boton${primero ? '' : ' linea'}`, type: 'button', onclick: () => abre(id, 'voz', titulo) }, 'Grabar voz'), que.includes('video') && h('button', { class: `boton${primero && !que.includes('voz') ? '' : ' linea'}`, type: 'button', onclick: () => abre(id, 'video', titulo) }, 'Grabarme')];
  const botonesGrabar = (g) => { const p = de(g.id); return p?.graba ? botones(g.id, p.graba, g.titulo, false) : null; };

  // ---------- Studio: qué grabar hoy y qué llegó
  let R = null, cuandoR = 0, pidiendo = false;
  async function recibidos(ya) {
    if (GRABAR) { R = EJ_RECIBIDO; return; } if (pidiendo || (!ya && Date.now() - cuandoR < 15000)) return; pidiendo = true;
    try { const r = await fetch('/api/recibidos', { cache: 'no-store' }); if (!r.ok) throw 0; const d = await r.json(), antes = JSON.stringify(R); R = d; if (JSON.stringify(R) !== antes) alCambiar(); } catch { if (!R) R = { ok: false, items: [] }; } finally { pidiendo = false; cuandoR = Date.now(); }
  }
  const TIPO = { voz: 'Tu voz', video: 'Tu video', audio: 'Audio', archivo: 'Archivo' };
  function studioArriba() {
    recibidos(); const P = estado()?.piezas, L = GRABAR ? EJ_HOY : P?.hoy ?? [], llego = (id) => R?.items?.find((x) => x.tarjeta && x.tarjeta === id);
    const fila = (x, i) => { const r = llego(x.id); return h('li', { class: 'guion' }, h('p', { class: 'menor' }, x.etiqueta), h('h3', null, x.titulo), h('div', { class: 'chips' }, x.que.includes('voz') && h('span', null, 'Tu voz'), x.que.includes('video') && h('span', null, 'Tu cara'), x.frases ? h('span', null, `${x.frases} frases`) : null), x.primera && h('p', { class: 'pz-primera' }, `«${x.primera}»`), r && h('p', { class: 'ya' }, `Recibido hoy ${r.hora}: llegó al Mac`), x.sin ? h('button', { class: 'pz-abre sin', type: 'button', onclick: () => abre(x.id, null, x.titulo) }, h('span', null, 'Sin pieza enlazada'), ico('flecha')) : h('div', { class: 'pz-fila' }, botones(x.id, x.que, x.titulo, i === 0 && !r))); };
    return [h('section', { class: 'seccion' }, cab('Para', 'grabar', 'hoy', L.length ? `¡${L.length}!` : null), !GRABAR && !P?.ok && !L.length ? h('p', { class: 'vacio' }, 'Las piezas: sin leer. Reintento en un momento.') : L.length ? h('ul', { class: 'grabar' }, L.map(fila)) : h('p', { class: 'vacio' }, 'Hoy nada espera tu voz ni tu cara.')),
      h('section', { class: 'seccion' }, cab('Recibido', 'hoy', null, R?.ok ? String(R.items.length) : null), !R ? h('p', { class: 'vacio' }, 'Mirando qué llegó…') : R.ok === false ? h('p', { class: 'vacio' }, 'Lo recibido: sin leer. Reintento en un momento.') : R.items.length ? h('ul', { class: 'pz-llego' }, R.items.map((x) => h('li', null, h('span', { class: 'chapa' }, ico('visto'), 'Recibido'), h('div', null, h('b', null, TIPO[x.tipo] ?? 'Archivo'), x.que && h('span', null, x.que), h('span', { class: 'menor' }, [x.hora, x.segundos ? mmss(x.segundos) : null, x.ancho ? `${x.ancho}×${x.alto}` : null, mb(x.bytes)].filter(Boolean).join(' · ')))))) : h('p', { class: 'vacio' }, 'Hoy todavía no llega nada.'), h('p', { class: 'nota' }, '«Recibido» es que llegó al Mac. No quiere decir que el reel esté hecho.'))];
  }
  // un enlace puede abrir una pieza al tiro: /?pieza=reel-0123456789#operaciones
  const pedida = new URLSearchParams(location.search).get('pieza'); if (pedida && /^[a-z]+-[0-9a-f]{10}$/.test(pedida)) { const t = setInterval(() => { if (estado()) { clearInterval(t); abre(pedida, new URLSearchParams(location.search).get('foco')); } }, 200); }
  return { abre, cierra, engancha, toca, espacio, botonesGrabar, studioArriba, paraHoy: () => studioArriba()[0], recibido: () => studioArriba()[1], tiene: (id) => GRABAR || !!de(id), abierta: () => !!A };
}
