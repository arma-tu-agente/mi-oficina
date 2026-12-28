// Las metas de arriba del día: una franja delgada en Hoy, Agente y Oficina. Siempre dos, lado a lado: una de resultado y una de proceso.
//   metas.json (en DIR, modo 600)   [{ id, tipo: 'resultado' | 'proceso', titulo, n, de, unidad?, fuente?, actualizado }]
// Los datos los maneja el agente con «node chat.mjs meta --agente <id> < metas.json»; la oficina solo los lee (GET /api/metas). Sin archivo, no hay franja.
import fs from 'node:fs'; import path from 'node:path'; import { execFile } from 'node:child_process';
import { DIR, limpio, sello } from './mensajes.mjs'; import { filtra } from './datos.mjs'; import { CANAL_YT } from './ajustes.mjs';
export const METAS = path.join(DIR, 'metas.json');
export const TIPOS = ['resultado', 'proceso'], TOPE = { titulo: 60, unidad: 24, fuente: 80, numero: 1e9, bytes: 8192 };
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/, FECHA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})?$/;
// filtra() ya saca https://…; esto agarra también «www.algo» y «algo.com/…», que en una franja tampoco van
const ENLACE = /(?:https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|cl|net|org|io|app|dev|ai|co|me|ly|tv|be|gg)\b)/i;

// ---------- validar lo que manda el agente: o pasa entero o no se guarda nada
export function valida(crudo, { ahora = sello() } = {}) {
  const mal = (t) => ({ error: t }); let d;
  try { d = typeof crudo === 'string' ? JSON.parse(crudo) : crudo; } catch { return mal('No es JSON válido.'); }
  if (!Array.isArray(d)) return mal('Tiene que ser una lista: [ { "tipo": "resultado", … }, { "tipo": "proceso", … } ].');
  if (d.length !== 2) return mal(`Son ${d.length} metas: tienen que ser exactamente 2, una de resultado y una de proceso.`);
  const texto = (v, tope, donde, opcional) => {
    if (v == null && opcional) return { v: '' }; if (typeof v !== 'string') return { e: `${donde}: tiene que ser texto.` };
    const t = limpio(v).replace(/\s+/g, ' '); if (!t && !opcional) return { e: `${donde}: está vacío.` }; if (t.length > tope) return { e: `${donde}: ${t.length} caracteres, el tope es ${tope}.` };
    if (filtra(t) !== t || ENLACE.test(t)) return { e: `${donde}: trae un correo, un teléfono, un RUT o un enlace, y eso no va en pantalla.` };
    if (/(?<!\p{L})gratis(?!\p{L})/iu.test(t)) return { e: `${donde}: en la marca se dice «sin costo».` };
    return { v: t };
  };
  const metas = [], ids = new Set();
  for (const [i, m] of d.entries()) {
    const dm = `Meta ${i + 1}`; if (!m || typeof m !== 'object' || Array.isArray(m)) return mal(`${dm}: tiene que ser un objeto.`);
    const sobra = Object.keys(m).find((k) => !['id', 'tipo', 'titulo', 'n', 'de', 'unidad', 'fuente', 'actualizado'].includes(k)); if (sobra) return mal(`${dm}: no conozco el campo «${sobra}».`);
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
  if (TIPOS.some((t) => metas.filter((m) => m.tipo === t).length !== 1)) return mal('Tiene que haber justo una meta de tipo "resultado" y una de tipo "proceso".');
  return { metas: TIPOS.map((t) => metas.find((m) => m.tipo === t)) };   // siempre en el mismo orden: resultado, proceso
}
export function guarda(metas) {
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); const tmp = `${METAS}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(metas, null, 1)}\n`, { mode: 0o600 }); fs.chmodSync(tmp, 0o600); fs.renameSync(tmp, METAS);
}
// lo guardado, validado de nuevo: un archivo tocado a mano que no pasa se trata como si no hubiera metas (y no hay franja)
export function leeMetas() {
  let t; try { t = fs.readFileSync(METAS, 'utf8'); } catch { return null; }
  if (t.length > TOPE.bytes) return null; const r = valida(t, { ahora: null }); return r.metas && r.metas.every((m) => m.actualizado) ? r.metas : null;
}
// modo Grabar: inventadas, iguales para todos
export const ejemplo = () => [
  { id: 'youtube-50', tipo: 'resultado', titulo: 'Suscriptores en YouTube', n: 9, de: 50, unidad: 'suscriptores', fuente: 'Canal de YouTube', actualizado: sello() },
  { id: 'shorts-hoy', tipo: 'proceso', titulo: 'Shorts subidos hoy', n: 0, de: 2, unidad: 'shorts', fuente: 'Tu agente', actualizado: sello() },
];

// ---------- YouTube: los suscriptores públicos del canal (OFICINA_CANAL_YT), sin clave de API: lo lee yt-dlp, si está instalado
export const CANAL = CANAL_YT, META_YT = 'youtube-50';
export function suscriptores() {
  if (!/^https:\/\/(www\.)?youtube\.com\//.test(CANAL)) return Promise.reject(new Error('Falta OFICINA_CANAL_YT, la dirección de tu canal (https://www.youtube.com/@tucanal)'));
  return new Promise((ok, mal) => execFile('yt-dlp', ['--skip-download', '--playlist-items', '1', '--print', '%(channel_follower_count)s', CANAL], { timeout: 90000, maxBuffer: 1 << 20 }, (e, out) => {
    if (e) return mal(new Error(e.killed ? 'yt-dlp tardó más de 90 segundos' : `yt-dlp falló: ${String(e.message).split('\n')[0].slice(0, 160)}`));
    const n = String(out).trim().split('\n').map((l) => l.trim()).find((l) => /^\d+$/.test(l)); return n == null ? mal(new Error(`yt-dlp no trajo un número (dijo «${String(out).trim().slice(0, 40)}»)`)) : ok(Number(n));
  }));
}
