// El HTML que manda un agente, dentro de la burbuja. Vive en un iframe aislado (sin allow-same-origin): acá solo se le cree el alto y una respuesta propuesta.
// Un mensaje vale si viene de la ventana de ese iframe, con origen opaco («null»), con la llave de ese iframe y con la forma exacta. Todo lo demás se ignora.
import { enGrande } from './adjuntos.js';
const MAXIMO = 420, marcos = new Map(); let tema = 'noche';
const forma = (d, campos) => d && typeof d === 'object' && Object.keys(d).length === campos.length && campos.every((k) => Object.hasOwn(d, k));
addEventListener('message', (e) => {
  if (e.origin !== 'null' || !e.source) return; let f = null; for (const x of marcos.keys()) if (x.contentWindow === e.source) f = x; if (!f) return; const m = marcos.get(f), d = e.data; if (d?.llave !== m.llave) return;
  if (d.tipo === 'alto' && forma(d, ['llave', 'tipo', 'alto']) && Number.isInteger(d.alto) && d.alto >= 1 && d.alto <= 20000) return m.alto(d.alto);
  if (d.tipo === 'respuesta' && forma(d, ['llave', 'tipo', 'texto']) && typeof d.texto === 'string' && d.texto.length <= 500) { const t = d.texto.toWellFormed().replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim(); if (t) m.responde(t); }
});
export function poneTema(t) { if (t === tema) return; tema = t; for (const f of marcos.keys()) f.contentWindow?.postMessage({ tema }, '*'); }   // «*» porque su origen es opaco; solo va el tema
function marco(h, a, alto, responde) {
  const llave = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const f = h('iframe', { class: 'snippet', sandbox: 'allow-scripts', name: llave, title: a.nombre, referrerpolicy: 'no-referrer', src: `/api/adjuntos/${a.id}?tema=${tema}` });
  const nace = tema; f.addEventListener('load', () => { if (nace !== tema) f.contentWindow?.postMessage({ tema }, '*'); }); marcos.set(f, { llave, alto, responde }); return f;
}
// o: { sugiere(texto): lo deja escrito en la caja, sin enviarlo · alCrecer(): cambió el alto }
export function verSnippet(h, ico, a, o = {}) {
  for (const f of marcos.keys()) if (!f.isConnected && marcos.get(f).puesto) marcos.delete(f);
  const f = marco(h, a, (n) => { marcos.get(f).puesto = true; f.style.height = `${Math.min(n, MAXIMO)}px`; caja.classList.toggle('largo', n > MAXIMO); o.alCrecer?.(); }, (t) => o.sugiere?.(t));
  const abre = () => { const g = marco(h, a, () => {}, (t) => { d.close(); o.sugiere?.(t); }), d = enGrande(h, ico, g, a.nombre, 'con-snippet'); d.addEventListener('close', () => marcos.delete(g)); };
  const caja = h('div', { class: 'adj adj-html' }, h('div', { class: 'adj-cab' }, h('b', null, a.nombre), h('button', { type: 'button', onclick: abre }, 'Ver grande')), f); return caja;
}
