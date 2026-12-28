// El chat de «Mi oficina» en disco: mensajes.jsonl, modo 600, donde solo se agregan líneas. Lo usan servidor.mjs y chat.mjs.
//   mensaje: { id, cuando, de: 'dueno' | 'agente', firma, texto, con? }     evento: { id, visto }
//   «con» dice con qué agente es la conversación. Sin «con» es la de siempre, la del agente de la marca ('marca').
//   «adjuntos» (opcional): hasta 5 { id, clase, nombre, mime, bytes, ancho?, alto?, segundos?, mini? }. Los archivos están en adjuntos/ (adjuntos.mjs). Con adjuntos, el texto puede ir vacío.
//   «card» (opcional) enlaza el mensaje con una card del panel del agente: { id, area, etiqueta }. Lo escribe /api/panel/responder.
// El lugar de cada línea en el archivo (n) sirve de marcador: «dame lo que hay después de la línea 40».
import fs from 'node:fs'; import path from 'node:path'; import { DATOS, DUENO, DOMINIO_UI } from './ajustes.mjs';
export const DIR = DATOS, ARCHIVO = path.join(DIR, 'mensajes.jsonl');
export const FIRMAS = ['Tu agente', 'Productor', 'Revisor', 'Conector', 'Radar', 'Contador', 'Archivero'], MAX = 2000, ULTIMOS = 300;
export const esId = (x) => typeof x === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
export const CON = 'marca', esCon = (x) => typeof x === 'string' && /^[a-z][a-z0-9-]{1,23}$/.test(x);
const CARD = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const esCard = (c) => !!c && typeof c === 'object' && CARD.test(c.id ?? '') && CARD.test(c.area ?? '') && typeof c.etiqueta === 'string' && c.etiqueta.length <= 400;
export const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
export function sello(f = new Date()) { const m = -f.getTimezoneOffset(), dd = (n) => String(Math.trunc(Math.abs(n))).padStart(2, '0'); return `${new Date(+f + m * 6e4).toISOString().slice(0, 19)}${m < 0 ? '-' : '+'}${dd(m / 60)}:${dd(m % 60)}`; }
// Lo que no se ve y sirve para esconder texto o simular otro mensaje: los caracteres de formato (\p{Cf}: ancho cero, marcas que dan vuelta el texto, «etiquetas»),
// los controles C1, los selectores de variación que no son de emoji y un puñado de rellenos invisibles. Los separadores de línea y de párrafo (U+2028, U+2029) pasan a ser un espacio.
// Se cuidan los emojis compuestos: el pegamento (U+200D) solo entre dos pictogramas, y las tres banderas que se escriben con etiquetas (Inglaterra, Escocia y Gales).
const INVISIBLE = /(\u{1F3F4}\u{E0067}\u{E0062}(?:\u{E0065}\u{E006E}\u{E0067}|\u{E0073}\u{E0063}\u{E0074}|\u{E0077}\u{E006C}\u{E0073})\u{E007F})|((?<=[\p{Extended_Pictographic}\uFE0F\u{1F3FB}-\u{1F3FF}])\u200D(?=\p{Extended_Pictographic}))|\p{Cf}|[\u0080-\u009f\u034f\u115f\u1160\u17b4\u17b5\u3164\uffa0\ufe00-\ufe0d]|[\u{E0100}-\u{E01EF}]/gu;
export const sinInvisibles = (t) => String(t).toWellFormed().replace(/[\u2028\u2029]/g, ' ').replace(INVISIBLE, (m, bandera, pegamento) => bandera ?? pegamento ?? '');
// deja los saltos de línea; saca lo que no se ve (controles y todo lo de arriba)
export const limpio = (t) => sinInvisibles(String(t).toWellFormed().replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')).trim();
// para entregarle un mensaje a un agente: una línea de JSON en la que nada invisible ni ningún salto de línea va suelto (todo eso sale escrito como \uXXXX)
export const enLinea = (o) => JSON.stringify(o).replace(/[\u007f-\u009f\u2028\u2029]|\p{Cf}/gu, (c) => [...c].map((x) => { const n = x.codePointAt(0); return n > 0xffff ? `\\u${(0xd800 + ((n - 0x10000) >> 10)).toString(16)}\\u${(0xdc00 + ((n - 0x10000) & 0x3ff)).toString(16)}` : `\\u${n.toString(16).padStart(4, '0')}`; }).join(''));
export const ADJ_CLASES = ['imagen', 'audio', 'video', 'pdf', 'html'];
export function adjunto(a) {
  if (!a || typeof a !== 'object' || !esId(a.id) || !ADJ_CLASES.includes(a.clase) || typeof a.nombre !== 'string') return null; const n = (k) => (Number.isSafeInteger(a[k]) && a[k] > 0 ? { [k]: a[k] } : {});
  return { id: a.id, clase: a.clase, nombre: a.nombre.slice(0, 120), mime: String(a.mime ?? ''), ...n('bytes'), ...n('ancho'), ...n('alto'), ...n('segundos'), ...(a.mini ? { mini: true } : {}) };
}
const adjuntosDe = (o) => (Array.isArray(o.adjuntos) ? o.adjuntos.slice(0, 5).map(adjunto).filter(Boolean) : []);
// un mensaje dicho solo con palabras, para donde no se pueden mostrar archivos
export const enPalabras = (m) => [m.texto, ...(m.adjuntos ?? []).map((a) => `[${{ imagen: 'Imagen', audio: 'Audio', video: 'Video', pdf: 'PDF', html: 'Vista' }[a.clase]}: ${a.nombre}]`)].filter(Boolean).join('\n');

// «archivo» (opcional): en la oficina de equipo cada persona tiene el suyo (personas/<id>/mensajes.jsonl); sin él, el de siempre.
const cache = new Map();
export function lee(archivo = ARCHIVO) {
  let s; try { s = fs.statSync(archivo); } catch (e) { if (e.code === 'ENOENT') return { total: 0, mensajes: [], vistos: [] }; throw e; }
  const k = `${s.ino}:${s.size}:${s.mtimeMs}`, c = cache.get(archivo); if (c?.k === k) return c.v;
  const L = fs.readFileSync(archivo, 'utf8').split('\n'); L.pop();   // lo que no termina en salto de línea todavía se está escribiendo
  const mensajes = new Map(), vistos = [];
  L.forEach((l, i) => { let o; try { o = JSON.parse(l); } catch { return; } if (!o || typeof o.id !== 'string') return;
    if (typeof o.visto === 'string') { const m = mensajes.get(o.id); if (m && !m.visto) { m.visto = o.visto; vistos.push({ n: i + 1, id: o.id, visto: o.visto }); } }
    else if (typeof o.texto === 'string' && ['dueno', 'agente'].includes(o.de) && typeof o.cuando === 'string' && !mensajes.has(o.id)) mensajes.set(o.id, { n: i + 1, id: o.id, cuando: o.cuando, de: o.de, firma: String(o.firma ?? ''), texto: o.texto, visto: null, con: esCon(o.con) ? o.con : CON, ...(esCard(o.card) ? { card: { id: o.card.id, area: o.card.area, etiqueta: o.card.etiqueta } } : {}), ...(adjuntosDe(o).length ? { adjuntos: adjuntosDe(o) } : {}) }); });
  const v = { total: L.length, mensajes: [...mensajes.values()], vistos }; if (cache.size > 200) cache.clear(); cache.set(archivo, { k, v }); return v;
}
export function agrega(o, archivo = ARCHIVO) {
  fs.mkdirSync(path.dirname(archivo), { recursive: true, mode: 0o700 }); const fd = fs.openSync(archivo, 'a+', 0o600);
  try {
    const { size, mode } = fs.fstatSync(fd); if (mode & 0o077) fs.fchmodSync(fd, 0o600);
    let antes = ''; if (size) { const b = Buffer.alloc(1); fs.readSync(fd, b, 0, 1, size - 1); if (b[0] !== 10) antes = '\n'; }   // si un corte dejó una línea a medias, no se pega a la nueva
    fs.writeSync(fd, `${antes}${JSON.stringify(o)}\n`);
  } finally { fs.closeSync(fd); }
}
// lo que hay después de la línea «desde». Si el archivo es más corto que eso, se reinició: va todo de nuevo.
export function nuevos(desde, con = CON, archivo = ARCHIVO) {
  const v = lee(archivo), reinicia = desde > v.total, d = reinicia ? 0 : desde, M = v.mensajes.filter((m) => m.n > d && m.con === con), suyos = new Set(v.mensajes.filter((m) => m.con === con).map((m) => m.id));
  return { hasta: v.total, reinicia, antiguos: Math.max(0, M.length - ULTIMOS), mensajes: M.slice(-ULTIMOS), vistos: Object.fromEntries(v.vistos.filter((x) => x.n > d && suyos.has(x.id)).map((x) => [x.id, x.visto])) };
}
// guarda uno tuyo (del dueño de la oficina). El mismo id dos veces es un reintento: no se repite.
export function delDueno(id, texto, con = CON, card = null, { archivo = ARCHIVO, firma = DUENO, adjuntos = [] } = {}) {
  const ya = lee(archivo).mensajes.find((m) => m.id === id); if (ya) return ya.de === 'dueno' && ya.texto === texto && ya.con === con && (ya.adjuntos ?? []).map((a) => a.id).join() === adjuntos.map((a) => a.id).join() ? { mensaje: ya, repetido: true } : { choque: true };
  agrega({ id, cuando: sello(), de: 'dueno', firma, texto, ...(con === CON ? {} : { con }), ...(esCard(card) ? { card } : {}), ...(adjuntos.length ? { adjuntos } : {}) }, archivo); return { mensaje: lee(archivo).mensajes.find((m) => m.id === id) };
}

// ---------- los agentes que se conectan a la oficina. El de la marca está siempre; los demás se anotan con «node chat.mjs conectar».
// agentes.json: { agentes: [{ id, nombre, de, ui?, cuando }] }. «ui» es la pantalla propia del agente, si tiene (https, dentro de OFICINA_DOMINIO_UI; sin ese dominio no se acepta ninguna).
export const esUi = (x) => { try { const u = new URL(x); return Boolean(DOMINIO_UI) && u.protocol === 'https:' && !u.username && !u.password && !u.port && (u.hostname === DOMINIO_UI || u.hostname.endsWith(`.${DOMINIO_UI}`)) && x.length < 200; } catch { return false; } };
// agentes.json, forma completa: presencia/<id>: un archivo vacío que la espera de cada agente toca mientras escucha.
const REGISTRO = path.join(DIR, 'agentes.json'), PRESENCIA = path.join(DIR, 'presencia'), ESCUCHA = 120000;
// colores.json: { <id>: "rosa" | … }. El color de la ficha de cada agente lo elige el dueño en la pestaña Agente y se guarda acá, no en agentes.json
// (que reescribe «conectar»), para que se vea igual en todos sus aparatos. Solo estos 8; sin color, el agente no aparece.
export const COLORES = ['rosa', 'amarillo', 'celeste', 'verde', 'rojo', 'magenta', 'gris', 'blanco'];
const PINTURA = path.join(DIR, 'colores.json');
const colores = () => { try { const o = JSON.parse(fs.readFileSync(PINTURA, 'utf8')); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
export function pinta(id, color) {
  const o = colores(); if (color) o[id] = color; else delete o[id];
  fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(`${PINTURA}.${process.pid}.tmp`, `${JSON.stringify(o, null, 1)}\n`, { mode: 0o600 }); fs.renameSync(`${PINTURA}.${process.pid}.tmp`, PINTURA);
}
export function agentes() {
  let L = []; try { L = JSON.parse(fs.readFileSync(REGISTRO, 'utf8')).agentes; } catch {}
  const todos = [{ id: CON, nombre: 'Tu agente', de: 'Tu marca' }, ...(Array.isArray(L) ? L : []).filter((a) => a && esCon(a.id) && a.id !== CON && typeof a.nombre === 'string' && a.nombre.trim()).slice(0, 12).map((a) => ({ id: a.id, nombre: limpio(a.nombre).slice(0, 24), de: limpio(a.de ?? '').slice(0, 40), ...(esUi(a.ui) ? { ui: a.ui } : {}) }))];
  const C = colores();
  return todos.map((a) => { let t = 0; try { t = fs.statSync(path.join(PRESENCIA, a.id)).mtimeMs; } catch {} return { ...a, ...(COLORES.includes(C[a.id]) ? { color: C[a.id] } : {}), escucha: Date.now() - t < ESCUCHA, ultima: t ? sello(new Date(t)) : null }; });
}
export function conecta(id, nombre, de = '', ui = null) {
  let L = []; try { L = JSON.parse(fs.readFileSync(REGISTRO, 'utf8')).agentes ?? []; } catch {}
  // al volver a conectarse queda en el mismo lugar de la lista: de ese lugar sale su escritorio en el mapa
  L = L.filter(Boolean); const yo = { id, nombre: limpio(nombre).slice(0, 24), de: limpio(de).slice(0, 40), ...(ui ? { ui } : {}), cuando: sello() }, i = L.findIndex((a) => a.id === id); if (i < 0) L.push(yo); else L[i] = yo;
  fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(`${REGISTRO}.${process.pid}.tmp`, `${JSON.stringify({ agentes: L }, null, 1)}\n`, { mode: 0o600 }); fs.renameSync(`${REGISTRO}.${process.pid}.tmp`, REGISTRO);
}
export function late(id) { try { fs.mkdirSync(PRESENCIA, { recursive: true, mode: 0o700 }); const f = path.join(PRESENCIA, id), a = new Date(); try { fs.utimesSync(f, a, a); } catch { fs.writeFileSync(f, '', { mode: 0o600 }); } } catch {} }
