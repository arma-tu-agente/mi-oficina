// El HTML que manda un agente, dentro de la burbuja. Vive en un iframe aislado (sin allow-same-origin): acá solo se le cree el alto, dónde está escribiendo la persona,
// una respuesta propuesta y un texto para recordar (lo elegido y comentado en una card, que el marco no puede guardar por su cuenta).
// Un mensaje vale si viene de la ventana de ese iframe, con origen opaco («null»), con la llave de ese iframe y con la forma exacta. Todo lo demás se ignora.
import { enGrande } from './adjuntos.js';
const MAXIMO = 420, TOPE_RESPUESTA = 2000, TOPE_RECUERDO = 8000, marcos = new Map(); let tema = 'noche';   // los topes son los de snippet.mjs
const forma = (d, campos) => d && typeof d === 'object' && Object.keys(d).length === campos.length && campos.every((k) => Object.hasOwn(d, k));
const mil = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '.'), entero = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
// lo recordado: por adjunto, solo en este aparato (como el borrador del chat) y solo las 20 cards más recientes. Vuelve únicamente al marco de ese mismo adjunto.
const CAJON = 'mi-oficina-cards', enMano = new Map(), cajon = () => { try { const o = JSON.parse(localStorage.getItem(CAJON)); return Array.isArray(o) ? o.filter((x) => Array.isArray(x) && x.length === 2 && x.every((y) => typeof y === 'string')) : []; } catch { return []; } };
const recuerdo = (id) => enMano.get(id) ?? cajon().find((x) => x[0] === id)?.[1];
function guarda(id, t) { enMano.set(id, t); try { localStorage.setItem(CAJON, JSON.stringify([[id, t], ...cajon().filter((x) => x[0] !== id)].slice(0, 20))); } catch {} }
const manda = (f, m) => f.contentWindow?.postMessage(m, '*');   // «*» porque su origen es opaco. Lo recordado solo se manda al marco que lo pidió con su llave
addEventListener('message', (e) => {
  if (e.origin !== 'null' || !e.source) return; let f = null; for (const x of marcos.keys()) if (x.contentWindow === e.source) f = x; if (!f) return; const m = marcos.get(f), d = e.data; if (d?.llave !== m.llave) return;
  if (d.tipo === 'alto' && forma(d, ['llave', 'tipo', 'alto']) && entero(d.alto, 1, 20000)) return m.alto(d.alto);
  if (d.tipo === 'foco' && forma(d, ['llave', 'tipo', 'y', 'alto']) && entero(d.y, 0, 20000) && entero(d.alto, 0, 20000)) return m.foco?.(d.y, d.alto);
  if (d.tipo === 'pide' && forma(d, ['llave', 'tipo'])) { m.pidio = true; const r = recuerdo(m.id); if (r) manda(f, { recuerdo: r }); return; }
  if (d.tipo === 'recuerda' && forma(d, ['llave', 'tipo', 'texto']) && typeof d.texto === 'string' && d.texto.length <= TOPE_RECUERDO) { guarda(m.id, d.texto); for (const [g, n] of marcos) if (g !== f && n.id === m.id && n.pidio && g.isConnected) manda(g, { recuerdo: d.texto }); return; }   // la burbuja y «Ver grande» muestran lo mismo
  if (d.tipo === 'larga' && forma(d, ['llave', 'tipo', 'largo']) && Number.isInteger(d.largo)) { m.dice(`Esa respuesta es muy larga: ${mil(d.largo)} caracteres, y caben ${mil(TOPE_RESPUESTA)}. No la escribí.`); return manda(f, { quedo: false }); }
  if (d.tipo === 'respuesta' && forma(d, ['llave', 'tipo', 'texto']) && typeof d.texto === 'string' && d.texto.length <= TOPE_RESPUESTA) {
    const t = d.texto.toWellFormed().replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim(); if (!t) return;
    const si = m.responde(t) !== false; m.dice(si ? '' : `No cabe junto a lo que ya tienes en la caja (son ${mil(TOPE_RESPUESTA)} caracteres en total). No toqué nada: envía o acorta eso y prueba de nuevo.`); manda(f, { quedo: si });
  }
});
export function poneTema(t) { if (t === tema) return; tema = t; for (const f of marcos.keys()) manda(f, { tema }); }
function marco(h, a, o) {   // o: { alto(n), responde(texto): false si no se pudo, dice(texto), foco?(y, alto) }
  const llave = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const f = h('iframe', { class: 'snippet', sandbox: 'allow-scripts', name: llave, title: a.nombre, referrerpolicy: 'no-referrer', src: `/api/adjuntos/${a.id}?tema=${tema}` }), m = { ...o, llave, id: a.id, pidio: false };
  const nace = tema; f.addEventListener('load', () => { if (nace !== tema) manda(f, { tema }); }); marcos.set(f, m); return f;
}
// o: { sugiere(texto): lo deja escrito en la caja, sin enviarlo; false si no cabe · alCrecer(): cambió el alto · alFoco(marco, y, alto): está escribiendo ahí adentro; alto 0, dejó de hacerlo }
export function verSnippet(h, ico, a, o = {}) {
  for (const f of marcos.keys()) if (!f.isConnected && marcos.get(f).puesto) marcos.delete(f);
  const linea = () => { const p = h('p', { class: 'adj-aviso', role: 'alert', hidden: true }); return [p, (t) => { p.textContent = t; p.hidden = !t; if (t) p.scrollIntoView({ block: 'nearest' }); }]; }, [aviso, dice] = linea();
  const f = marco(h, a, { alto: (n) => { marcos.get(f).puesto = true; f.style.height = `${Math.min(n, MAXIMO)}px`; caja.classList.toggle('largo', n > MAXIMO); o.alCrecer?.(); }, responde: (t) => o.sugiere?.(t), dice, foco: (y, n) => o.alFoco?.(f, y, n) });
  const abre = () => {
    const [av, di] = linea(), g = marco(h, a, { alto: () => {}, dice: di, responde: (t) => { if (o.sugiere?.(t) === false) return false; d.close(); o.sugiere?.(t); return true; } });
    const d = enGrande(h, ico, g, a.nombre, 'con-snippet'); g.before(av); d.addEventListener('close', () => marcos.delete(g));
  };
  const caja = h('div', { class: 'adj adj-html' }, h('div', { class: 'adj-cab' }, h('b', null, a.nombre), h('button', { type: 'button', onclick: abre }, 'Ver grande')), f, aviso); return caja;   // el aviso va abajo, junto al botón que lo provocó
}
