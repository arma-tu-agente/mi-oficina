// Las metas de la oficina: arriba en Hoy, Agente y Oficina. En el computador van en la barra, entre «MI OFICINA» y la navegación;
// en el teléfono, en una fila deslizable bajo la barra. De 1 a 4, cada una de resultado o de proceso.
// La fecha meta es UNA para todo el set, la del sprint.
//   metas.json (en DIR, modo 600)   { sprint?: { hasta: 'AAAA-MM-DD', nombre? }, metas: [{ id, tipo: 'resultado' | 'proceso', titulo, n, de, unidad?, fuente?, actualizado }] }
//   El formato viejo (la lista sola, sin sprint) se sigue aceptando: se muestra sin fecha.
// Los datos los maneja el agente con «node chat.mjs meta --agente <id> < metas.json»; la oficina solo los lee (GET /api/metas). Sin archivo, no hay metas.
import fs from 'node:fs'; import path from 'node:path'; import { execFile } from 'node:child_process';
import { DIR, limpio, sello } from './mensajes.mjs'; import { filtra } from './datos.mjs'; import { CANAL_YT } from './ajustes.mjs';
export const METAS = path.join(DIR, 'metas.json');
export const TIPOS = ['resultado', 'proceso'], CUANTAS = { min: 1, max: 4 }, TOPE = { titulo: 60, unidad: 24, fuente: 80, sprint: 30, numero: 1e9, bytes: 8192 };
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/, FECHA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})?$/, DIA = /^(\d{4})-(\d{2})-(\d{2})$/;
const CAMPOS = ['id', 'tipo', 'titulo', 'n', 'de', 'unidad', 'fuente', 'actualizado'];
// «sprint.hasta» es el día meta del set: AAAA-MM-DD de verdad (no 2027-02-30)
const diaValido = (t) => { const m = DIA.exec(t); if (!m) return false; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]; };
// filtra() ya saca https://…; esto agarra también «www.algo» y «algo.com/…», que en una franja tampoco van
const ENLACE = /(?:https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|cl|net|org|io|app|dev|ai|co|me|ly|tv|be|gg)\b)/i;

// ---------- validar lo que manda el agente: o pasa entero o no se guarda nada
export function valida(crudo, { ahora = sello() } = {}) {
  const mal = (t) => ({ error: t }); let d;
  try { d = typeof crudo === 'string' ? JSON.parse(crudo) : crudo; } catch { return mal('No es JSON válido.'); }
  const FORMA = 'Tiene que ser { "sprint": { "hasta": "2027-01-31" }, "metas": [ { "tipo": "resultado", … }, … ] }.';
  let sprint = null;
  if (!Array.isArray(d)) {   // el formato nuevo; la lista sola es el viejo, sin sprint
    if (!d || typeof d !== 'object') return mal(FORMA);
    const sobra = Object.keys(d).find((k) => !['sprint', 'metas'].includes(k)); if (sobra) return mal(`No conozco el campo «${sobra}»: van «sprint» y «metas».`);
    if (d.sprint != null) {
      const sp = d.sprint; if (typeof sp !== 'object' || Array.isArray(sp)) return mal('«sprint» es { "hasta": "2027-01-31", "nombre": "opcional" }.');
      const so = Object.keys(sp).find((k) => !['hasta', 'nombre'].includes(k)); if (so) return mal(`Sprint: no conozco el campo «${so}»: van «hasta» y «nombre».`);
      if (typeof sp.hasta !== 'string' || !diaValido(sp.hasta)) return mal('Sprint: «hasta» es la fecha meta del set, como "2027-01-31".');
      sprint = { hasta: sp.hasta };
    }
    if (!Array.isArray(d.metas)) return mal(FORMA); d = { ...d, lista: d.metas };
  } else d = { lista: d };
  const L = d.lista;
  if (L.length < CUANTAS.min || L.length > CUANTAS.max) return mal(`Son ${L.length} metas: van de ${CUANTAS.min} a ${CUANTAS.max}.`);
  const texto = (v, tope, donde, opcional) => {
    if (v == null && opcional) return { v: '' }; if (typeof v !== 'string') return { e: `${donde}: tiene que ser texto.` };
    const t = limpio(v).replace(/\s+/g, ' '); if (!t && !opcional) return { e: `${donde}: está vacío.` }; if (t.length > tope) return { e: `${donde}: ${t.length} caracteres, el tope es ${tope}.` };
    if (filtra(t) !== t || ENLACE.test(t)) return { e: `${donde}: trae un correo, un teléfono, un RUT o un enlace, y eso no va en pantalla.` };
    if (/(?<!\p{L})gratis(?!\p{L})/iu.test(t)) return { e: `${donde}: en la marca se dice «sin costo».` };
    return { v: t };
  };
  if (sprint && d.sprint.nombre != null) { const r = texto(d.sprint.nombre, TOPE.sprint, 'Sprint, nombre', true); if (r.e) return mal(r.e); if (r.v) sprint.nombre = r.v; }
  const metas = [], ids = new Set();
  for (const [i, m] of L.entries()) {
    const dm = `Meta ${i + 1}`; if (!m || typeof m !== 'object' || Array.isArray(m)) return mal(`${dm}: tiene que ser un objeto.`);
    const sobra = Object.keys(m).find((k) => !CAMPOS.includes(k)); if (sobra) return mal(sobra === 'fecha' ? `${dm}: la fecha meta es una sola para todas, va en «sprint»: { "sprint": { "hasta": "2027-01-31" }, "metas": [ … ] }.` : `${dm}: no conozco el campo «${sobra}».`);
    if (typeof m.id !== 'string' || !ID.test(m.id)) return mal(`${dm}: el id va en minúsculas, números o guiones (hasta 40), como "youtube-50".`); if (ids.has(m.id)) return mal(`${dm}: el id «${m.id}» está repetido.`); ids.add(m.id);
    if (!TIPOS.includes(m.tipo)) return mal(`${dm} (${m.id}): «tipo» es "resultado" o "proceso".`);
    const x = { id: m.id, tipo: m.tipo };
    for (const [k, tope, opc] of [['titulo', TOPE.titulo, false], ['unidad', TOPE.unidad, true], ['fuente', TOPE.fuente, true]]) { const r = texto(m[k], tope, `${dm} (${m.id}), ${k}`, opc); if (r.e) return mal(r.e); if (r.v) x[k] = r.v; }
    if (!Number.isInteger(m.n) || m.n < 0 || m.n > TOPE.numero) return mal(`${dm} (${m.id}): «n» es un número entero desde 0 (lo que llevas).`);
    if (!Number.isInteger(m.de) || m.de < 1 || m.de > TOPE.numero) return mal(`${dm} (${m.id}): «de» es un número entero desde 1 (la meta).`);
    x.n = m.n; x.de = m.de;
    if (m.actualizado != null && (typeof m.actualizado !== 'string' || !FECHA.test(m.actualizado) || Number.isNaN(Date.parse(m.actualizado)))) return mal(`${dm} (${m.id}): «actualizado» es una fecha como "2026-12-28T01:12:00-03:00" (o déjalo fuera y va la hora de ahora).`);
    x.actualizado = m.actualizado ?? ahora;
    metas.push(x);
  }
  return { sprint, metas };   // las metas en el orden en que vienen: así se ven de izquierda a derecha
}
// siempre se guarda en el formato nuevo (con «sprint» solo si hay)
export function guarda({ sprint, metas }) {
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); const tmp = `${METAS}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(sprint ? { sprint, metas } : { metas }, null, 1)}\n`, { mode: 0o600 }); fs.chmodSync(tmp, 0o600); fs.renameSync(tmp, METAS);
}
// lo guardado, validado de nuevo: { sprint, metas } o null. Un archivo tocado a mano que no pasa se trata como si no hubiera metas (y no se muestran)
export function leeMetas() {
  let t; try { t = fs.readFileSync(METAS, 'utf8'); } catch { return null; }
  if (t.length > TOPE.bytes) return null; const r = valida(t, { ahora: null }); return r.metas && r.metas.every((m) => m.actualizado) ? { sprint: r.sprint, metas: r.metas } : null;
}
// modo Grabar: inventadas, iguales para todos (el sprint, a 30 días de hoy)
export const ejemplo = () => ({ sprint: { hasta: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10) }, metas: [
  { id: 'tortas-mes', tipo: 'resultado', titulo: 'Tortas', n: 12, de: 40, unidad: 'tortas vendidas', fuente: 'Registro de ventas', actualizado: sello() },
  { id: 'reels-semana', tipo: 'proceso', titulo: 'Reels', n: 9, de: 14, unidad: 'reels programados', fuente: 'Tablero de reels', actualizado: sello() },
  { id: 'taller', tipo: 'resultado', titulo: 'Taller', n: 3, de: 10, unidad: 'inscritos', fuente: 'Formulario', actualizado: sello() },
  { id: 'youtube-subs', tipo: 'resultado', titulo: 'YouTube', n: 20, de: 80, unidad: 'suscriptores', fuente: 'Canal de YouTube', actualizado: sello() },
] });

// ---------- YouTube: los suscriptores públicos del canal (OFICINA_CANAL_YT), sin clave de API: lo lee yt-dlp, si está instalado
export const CANAL = CANAL_YT;
// cuál meta es la de YouTube, aunque cambie de id: primero un id «youtube» o «youtube-…»; si no hay, la única con «YouTube» en el título
export function metaYoutube(L) {
  const porId = L.findIndex((m) => m.id === 'youtube' || m.id.startsWith('youtube-')); if (porId >= 0) return { i: porId };
  const T = L.map((m, i) => (/youtube/i.test(m.titulo) ? i : -1)).filter((i) => i >= 0);
  return T.length === 1 ? { i: T[0] } : { error: T.length ? `Hay ${T.length} metas con «YouTube» en el título: ponle a la de los suscriptores un id que empiece con «youtube-».` : 'No hay una meta de YouTube (un id que empiece con «youtube-» o «YouTube» en el título).' };
}
export function suscriptores() {
  if (!/^https:\/\/(www\.)?youtube\.com\//.test(CANAL)) return Promise.reject(new Error('Falta OFICINA_CANAL_YT, la dirección de tu canal (https://www.youtube.com/@tucanal)'));
  return new Promise((ok, mal) => execFile('yt-dlp', ['--skip-download', '--playlist-items', '1', '--print', '%(channel_follower_count)s', CANAL], { timeout: 90000, maxBuffer: 1 << 20 }, (e, out) => {
    if (e) return mal(new Error(e.killed ? 'yt-dlp tardó más de 90 segundos' : `yt-dlp falló: ${String(e.message).split('\n')[0].slice(0, 160)}`));
    const n = String(out).trim().split('\n').map((l) => l.trim()).find((l) => /^\d+$/.test(l)); return n == null ? mal(new Error(`yt-dlp no trajo un número (dijo «${String(out).trim().slice(0, 40)}»)`)) : ok(Number(n));
  }));
}
