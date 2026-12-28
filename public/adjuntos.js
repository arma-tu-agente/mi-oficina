// Los archivos del chat en el navegador: la bandeja para elegir, pegar, arrastrar o grabar, y cómo se ve cada uno dentro de un mensaje.
// Nada sale de este aparato hasta tocar «Enviar»: lo que se descarta nunca se subió. La subida es la misma de Hoy (graba.js), a /api/adjuntos.
import { verSnippet } from './snippet.js'; import { grabacion, puedeGrabar, subida, mb, mmss } from './graba.js';
export const TOPE = 25 * 1024 * 1024, MAX_ADJ = 5; const MAX_SEG = 600;
const peso = (n) => (n >= 104858 ? mb(n) : `${Math.max(1, Math.round(n / 1024))} KB`);
const POR_EXT = { jpg: 'imagen', jpeg: 'imagen', png: 'imagen', webp: 'imagen', gif: 'imagen', heic: 'imagen', heif: 'imagen', m4a: 'audio', mp3: 'audio', wav: 'audio', ogg: 'audio', oga: 'audio', opus: 'audio', mp4: 'video', m4v: 'video', mov: 'video', webm: 'video', pdf: 'pdf' };
// solo para avisar antes de subir: lo que vale es la revisión del servidor, que mira el contenido
function claseDe(f) { const t = f.type || '', e = POR_EXT[f.name.split('.').pop().toLowerCase()]; if (/svg|html/.test(t)) return null; if (/^image\/(jpeg|png|webp|gif|heic|heif)$/.test(t)) return 'imagen'; if (t === 'application/pdf') return 'pdf'; if (t.startsWith('audio/')) return 'audio'; if (t.startsWith('video/')) return 'video'; return e ?? null; }
const nombreSuyo = (f) => (/^image\.(png|jpe?g)$/i.test(f.name) ? `imagen.${f.name.split('.').pop()}` : f.name || 'archivo');

// ---------- ver una imagen en grande
export function enGrande(h, ico, dentro, rotulo, clase = '') {
  const d = h('dialog', { class: `grande ${clase}`, 'aria-label': rotulo }, h('button', { type: 'button', class: 'cierra', 'aria-label': 'Cerrar', onclick: () => d.close() }, ico('cruz')), dentro);
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  // con el teclado del teléfono abierto, el modal ocupa solo lo que de verdad se ve
  const vv = window.visualViewport, ajusta = () => { if (vv.scale > 1.05) return; const t = document.documentElement.clientHeight - vv.height > 120; d.classList.toggle('con-teclado', t); d.style.height = t ? `${vv.height}px` : ''; d.style.top = t ? `${vv.offsetTop}px` : ''; const a = document.activeElement; if (t && a?.matches('textarea') && d.contains(a)) a.scrollIntoView({ block: 'nearest' }); };
  vv?.addEventListener('resize', ajusta); vv?.addEventListener('scroll', ajusta); d.addEventListener('close', () => { vv?.removeEventListener('resize', ajusta); vv?.removeEventListener('scroll', ajusta); d.remove(); }); document.body.append(d); d.showModal(); return d;
}
// ---------- un archivo dentro de un mensaje. a: lo que guardó el servidor, o una pieza que todavía está en este aparato (con su «url» local)
export function verAdjunto(h, ico, a, o) {
  if (a.clase === 'html') return verSnippet(h, ico, a, o);
  const url = a.url ?? `/api/adjuntos/${a.id}`, falta = (e) => e.target.replaceWith(h('span', { class: 'adj-falta' }, `No se puede mostrar acá: ${a.nombre}`));
  if (a.clase === 'imagen') {
    const img = h('img', { src: a.url ?? (a.mini ? `${url}?mini=1` : url), alt: a.nombre, width: a.ancho, height: a.alto, loading: a.ancho ? 'lazy' : null, decoding: 'async', onerror: falta });
    return h('button', { type: 'button', class: 'adj adj-img', 'aria-label': `Ver en grande: ${a.nombre}`, onclick: () => enGrande(h, ico, h('img', { src: url, alt: a.nombre }), a.nombre) }, img);
  }
  if (a.clase === 'audio') return h('div', { class: 'adj adj-audio' }, h('audio', { controls: true, preload: 'metadata', src: url, 'aria-label': a.nombre }), h('small', null, [a.segundos ? mmss(a.segundos) : null, a.nombre].filter(Boolean).join(' · ')));
  if (a.clase === 'video') return h('div', { class: 'adj adj-video' }, h('video', { controls: true, playsinline: true, preload: 'metadata', src: url, width: a.ancho, height: a.alto, 'aria-label': a.nombre }));
  const cuerpo = [h('span', { class: 'adj-tipo', 'aria-hidden': 'true' }, a.clase === 'pdf' ? 'PDF' : '…'), h('span', null, h('b', null, a.nombre), a.bytes && h('small', null, peso(a.bytes)))];
  return a.url || !a.id ? h('div', { class: 'adj adj-doc' }, cuerpo) : h('a', { class: 'adj adj-doc', href: url, download: a.nombre, 'aria-label': `Descargar ${a.nombre}` }, cuerpo);
}
// sube una pieza si todavía no está arriba. Se puede llamar de nuevo tras un corte: sigue desde donde quedó.
export async function subePieza(p, alAvance) { if (p.subido) return; p.corre ??= subida(p.archivo, p.nombre, null, (n) => { p.va = n; alAvance(); }, '/api/adjuntos'); const r = await p.corre(); if (!r.adjunto) throw new Error('No se pudo subir.'); p.subido = r.adjunto; p.va = p.archivo.size; alAvance(); }
export const suelta = (piezas) => { for (const p of piezas) if (p.url) URL.revokeObjectURL(p.url); };

// ---------- la bandeja del redactor
// tope: cuántos caben (el turno usa la misma bandeja para un solo audio: audio-card.js)
export function creaBandeja({ h, ico, avisa, ejemplo, alCambiar, tope = MAX_ADJ }) {
  let piezas = [], G = null, st = 'nada', tic = null, turno = 0;
  const dice = (t) => { aviso.textContent = t; }, nodo = h('div', { class: 'bandeja', hidden: true }), aviso = h('p', { class: 'adj-aviso', role: 'alert' }), reloj = h('span', { class: 'reloj' }, '0:00');
  const elige = h('input', { type: 'file', multiple: true, hidden: true, accept: 'image/*,audio/*,video/*,application/pdf', 'aria-label': 'Elegir archivos' });
  const clip = h('button', { type: 'button', class: 'adjunta', 'aria-label': 'Adjuntar imagen, audio, video o PDF', title: 'Adjuntar', onclick: () => (ejemplo ? avisa?.('Modo Grabar: es un ejemplo, acá no se sube nada') : elige.click()) }, ico('clip'));
  const micro = h('button', { type: 'button', class: 'adjunta micro', 'aria-label': 'Grabar un audio', title: 'Grabar un audio', onclick: () => (ejemplo ? avisa?.('Modo Grabar: es un ejemplo, acá no se graba nada') : graba()) }, ico('micro'));
  elige.addEventListener('change', () => { agrega([...elige.files]); elige.value = ''; });
  function agrega(L, extra = {}) {
    if (ejemplo) { avisa?.('Modo Grabar: es un ejemplo, acá no se sube nada'); return; } const malos = []; dice('');
    for (const f of L) {
      const clase = claseDe(f), n = f.name || 'ese archivo';
      if (piezas.length >= tope) { malos.push(`Van hasta ${tope} archivos por mensaje.`); break; } if (!clase) { malos.push(`«${n}» no lo recibo. Sirven imágenes, audios, videos y PDF.`); continue; }
      if (!f.size) { malos.push(`«${n}» llegó vacío. Elígelo de nuevo.`); continue; } if (f.size > TOPE) { malos.push(`«${n}» pesa ${mb(f.size)} y el tope es 25 MB.${document.body.classList.contains('de-equipo') ? '' : ' Para algo más grande usa «Subir archivo», en Hoy.'}`); continue; }
      piezas.push({ archivo: f, nombre: nombreSuyo(f), clase, bytes: f.size, url: URL.createObjectURL(f), va: 0, subido: null, ...extra });
    }
    dice(malos.join(' ')); pinta();
  }
  const quita = (p) => { suelta([p]); piezas = piezas.filter((x) => x !== p); dice(''); pinta(); };
  async function graba() {
    if (st !== 'nada') return; dice(''); if (piezas.length >= tope) { dice(`Van hasta ${tope} archivos por mensaje.`); return pinta(); } if (!puedeGrabar()) { dice('Este navegador no deja grabar acá. Usa el clip para elegir un audio.'); return pinta(); }
    const yo = ++turno, g = G = grabacion('audio', { estudio: false }); st = 'pidiendo'; pinta();
    try { await g.abre(); if (yo !== turno) return g.suelta(); await g.empieza(); if (yo !== turno) return g.suelta(); } catch (e) { g.suelta(); if (yo === turno) { st = 'nada'; dice(e.message); pinta(); } return; }
    st = 'grabando'; reloj.textContent = '0:00'; pinta(); tic = setInterval(() => { reloj.textContent = mmss(g.segundos()); if (g.segundos() >= MAX_SEG) para(); }, 300);
  }
  async function para() {
    if (st !== 'grabando') return; clearInterval(tic); st = 'cerrando'; const g = G;
    try { const r = await g.para(); g.suelta(); st = 'nada'; agrega([new File([r.blob], `audio.${r.ext}`, { type: r.blob.type.split(';')[0].replace('video/', 'audio/') })], { segundos: r.segundos }); } catch (e) { g.suelta(); st = 'nada'; dice(e.message); pinta(); } G = null;
  }
  function descarta() { turno++; clearInterval(tic); G?.suelta(); G = null; st = 'nada'; pinta(); }
  const barra = h('div', { class: 'grabando-audio' }, h('i', { class: 'punto late', 'aria-hidden': 'true' }), reloj, h('span', { class: 'que', role: 'status' }), h('button', { type: 'button', onclick: descarta }, 'Descartar'), h('button', { type: 'button', class: 'listo', onclick: para }, tope === 1 ? 'Parar' : 'Listo'));
  const vistas = new Map();
  function pinta() {
    const graba = st !== 'nada'; barra.querySelector('.que').textContent = st === 'pidiendo' ? 'Dale permiso al micrófono…' : 'Grabando'; barra.querySelector('.listo').disabled = st !== 'grabando';
    for (const p of vistas.keys()) if (!piezas.includes(p)) vistas.delete(p);   // no se rehace lo que ya está: cortaría el audio que está escuchando
    for (const p of piezas) if (!vistas.has(p)) vistas.set(p, h('li', { class: `pieza-${p.clase}` }, verAdjunto(h, ico, p), h('button', { type: 'button', class: 'quita', 'aria-label': `Quitar ${p.nombre}`, onclick: () => quita(p) }, ico('cruz'))));
    const L = [aviso.textContent && aviso, piezas.length && h('ul', null, piezas.map((p) => vistas.get(p))), graba && barra].filter(Boolean); nodo.replaceChildren(...L); nodo.hidden = !L.length; clip.disabled = graba; alCambiar();
  }
  return { nodo, clip, micro, elige, agrega, lista: () => piezas, pon(L) { piezas = L; pinta(); }, termina: async () => { if (st === 'grabando') await para(); else if (st === 'pidiendo') descarta(); }, cuantas: () => piezas.length, ocupada: () => st !== 'nada', toma() { const L = piezas; piezas = []; dice(''); pinta(); return L; }, deja: () => { if (st === 'grabando') para(); else if (st === 'pidiendo') descarta(); } };
}
