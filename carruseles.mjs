// Los carruseles en Studio: una subcarpeta por carrusel dentro de OFICINA_CARRUSELES, con sus láminas (lamina-1.png, lamina-2.png… o 1.png, 2.png…), pie.txt y ficha.json:
//   { "titulo": "…", "fecha": "2027-01-10", "hora": "12:00", "estado": "revisar" | "programado" | "publicado", "revision": "Pasó la revisión" }      (todo es opcional)
// Acá solo se lee. El id de cada uno sale de su carpeta y de lo que hay adentro: si cambia una lámina o el pie, vuelve a esperar tu sí, porque lo que aprobaste es lo que viste.
// La página nunca manda una ruta: manda el id y el número de lámina, y el archivo sale del índice que se arma acá. No se siguen enlaces ni se sale de la carpeta.
// Las láminas viajan livianas: una copia en JPEG de 900 px (240 para la chica), guardada en <OFICINA_DATOS>/laminas. La hace sips, que viene en el Mac; sin sips, o si el original ya pesa menos, va el original.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFile } from 'node:child_process';
import { CARRUSELES, DATOS, PUBLICO } from './ajustes.mjs'; import { filtra, huella } from './datos.mjs';
const LAMINA = /^(lamina-)?0?(\d{1,2})\.(png|jpe?g)$/i, ANCHO = { chica: 240, grande: 900 }, CACHE = path.join(DATOS, 'laminas'), MAX = 20, PESO = 20e6, CUANTOS = 200, GUARDA = 600, ETAPAS = ['revisar', 'programado', 'publicado'];
const lee = (f) => { try { return fs.lstatSync(f).isFile() && fs.statSync(f).size < 200000 ? fs.readFileSync(f, 'utf8') : ''; } catch { return ''; } }, dd = (n) => String(n).padStart(2, '0');
const texto = (s, n) => filtra(String(s ?? '').replace(/\*\*/g, '').trim()).slice(0, n), raiz = () => { try { return fs.realpathSync(CARRUSELES); } catch { return null; } };
// la huella de un archivo, recordada mientras no cambie: así copiar la carpeta a otro lado no hace que vuelvan a esperar tu sí
const HUELLAS = new Map(); function deArchivo(f, s) { const k = `${f}:${s.size}:${s.mtimeMs}`; let v = HUELLAS.get(k); if (!v) { if (HUELLAS.size > 5000) HUELLAS.clear(); v = crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex'); HUELLAS.set(k, v); } return v; }
const esImagen = (f, ext) => { let d; try { d = fs.openSync(f, 'r'); const b = Buffer.alloc(4); fs.readSync(d, b, 0, 4, 0); return /png/i.test(ext) ? b.toString('latin1') === '\x89PNG' : b[0] === 0xff && b[1] === 0xd8; } catch { return false; } finally { if (d != null) fs.closeSync(d); } };

// { L: láminas en orden, falta: el número de la que falta en medio (o null) }
export function laminasDe(dir) {
  let N = []; try { N = fs.readdirSync(dir).map((f) => [f, f.match(LAMINA)]).filter(([, m]) => m); } catch { return { L: [], falta: null }; } const conNombre = N.some(([, m]) => m[1]), M = new Map();
  for (const [f, m] of N.sort((a, b) => (a[0] < b[0] ? -1 : 1))) { const n = Number(m[2]); if (!n || n > MAX || (conNombre && !m[1]) || M.has(n)) continue; const r = path.join(dir, f); try { const s = fs.lstatSync(r); if (s.isFile() && s.size > 0 && s.size < PESO && esImagen(r, m[3])) M.set(n, { f, h: deArchivo(r, s), b: s.size }); } catch {} }
  const top = Math.max(0, ...M.keys()); for (let n = 1; n <= top; n++) if (!M.has(n)) return { L: [], falta: n }; return { L: [...M.entries()].sort((a, b) => a[0] - b[0]).map(([, x]) => x), falta: null };
}
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'], cuando = (f, h) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(f ?? ''); if (!m) return null; const d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getMonth() + 1 === +m[2] ? `${DIAS[d.getDay()]} ${d.getDate()}-${dd(d.getMonth() + 1)}${/^([01]\d|2[0-3]):[0-5]\d$/.test(h ?? '') ? `, ${h}` : ''}` : null; };
let INDICE = new Map();   // id → su carpeta y sus láminas: solo lo que encontró la última lectura
// con: le suma a cada tarjeta lo que ya decidiste (datos.mjs)
export function carruseles(con = (x) => x) {
  const R = raiz(), I = new Map(), items = []; let N; try { N = fs.readdirSync(R ?? CARRUSELES, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.')).slice(0, CUANTOS); } catch { INDICE = I; return { ok: false, items }; }
  for (const { name } of N) {
    const dir = path.join(R, name), { L, falta } = laminasDe(dir); let j = {}; try { const x = JSON.parse(lee(path.join(dir, 'ficha.json')) || '{}'); if (x && typeof x === 'object' && !Array.isArray(x)) j = x; } catch {} if (!L.length && falta == null && !Object.keys(j).length) continue;
    const pie = texto(lee(path.join(dir, 'pie.txt')), 2500), titulo = texto(j.titulo || name.replace(/^\d{4}-\d\d-\d\d-/, '').replace(/[-_]+/g, ' '), 160), sale = cuando(j.fecha, j.hora), id = huella('carrusel', JSON.stringify([name, L.map((x) => x.h), pie])), v = id.slice(-10);
    const c = con({ id, tipo: 'carrusel', etiqueta: 'Carrusel', titulo, cuando: sale, orden: `${j.fecha ?? '9999'} ${j.hora ?? ''}`, pregunta: '¿Va así el carrusel?', pie, revision: texto(j.revision, 120), laminas: L.length ? { id, n: L.length, v } : null }), d = c.decidido?.decision, e = ETAPAS.includes(j.estado) ? j.estado : 'revisar';
    c.etapa = !L.length ? 'agente' : e !== 'revisar' ? e : d === 'cambiar' ? 'agente' : d === 'descartar' ? 'fuera' : d === 'dale' ? 'programado' : 'revisar';
    c.sigue = !L.length ? (falta ? `Le falta la lámina ${falta}` : 'Todavía no tiene láminas') : c.etapa === 'agente' ? 'Pediste un cambio. Lo tiene tu agente' : c.etapa === 'fuera' ? 'Lo descartaste' : c.etapa === 'publicado' ? 'Ya salió' : c.etapa === 'programado' ? (sale ? `Sale el ${sale}` : 'Aprobado. Falta su fecha') : 'Espera tu sí';
    if (L.length) I.set(id, { dir, L }); items.push(c);
  }
  INDICE = I; items.sort((a, b) => (a.orden < b.orden ? -1 : a.orden > b.orden ? 1 : 0)); return { ok: true, items: items.map(({ orden, ...c }) => c) };
}

// ---------- la copia liviana. De a dos conversiones a la vez
const haciendo = new Map(), cola = []; let corriendo = 0;
const turno = () => new Promise((ok) => { if (corriendo < 2) { corriendo++; ok(); } else cola.push(ok); }), suelta = () => { const s = cola.shift(); if (s) s(); else corriendo--; };
function ordena() { try { const F = fs.readdirSync(CACHE).map((f) => { const r = path.join(CACHE, f); return { r, t: fs.statSync(r).mtimeMs }; }); if (F.length > GUARDA) for (const x of F.sort((a, b) => a.t - b.t).slice(0, F.length - GUARDA)) fs.rmSync(x.r, { force: true }); } catch {} }   // las más viejas se van: se vuelven a hacer si hacen falta
async function liviana(id, n, tipo) {
  const o = INDICE.get(id), R = raiz(), x = o?.L[n - 1]; if (!R || !x) return null; const f = path.join(o.dir, x.f);
  // se mira de nuevo al servir: que siga siendo un archivo de verdad, dentro de la carpeta, y el mismo que se leyó
  try { const s = fs.lstatSync(f); if (!s.isFile() || fs.realpathSync(f) !== f || !f.startsWith(R + path.sep) || deArchivo(f, s) !== x.h) return null; } catch { return null; }
  const sale = path.join(CACHE, `${x.h.slice(0, 24)}-${tipo}.jpg`); if (!fs.existsSync(sale)) {
    if (!haciendo.has(sale)) haciendo.set(sale, (async () => { await turno(); const tmp = `${sale}.${process.pid}.tmp.jpg`; try { fs.mkdirSync(CACHE, { recursive: true, mode: 0o700 }); await new Promise((ok, mal) => execFile('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '78', '--resampleWidth', String(ANCHO[tipo]), f, '--out', tmp], { timeout: 15000 }, (e) => (e ? mal(e) : ok()))); fs.chmodSync(tmp, 0o600); fs.renameSync(tmp, sale); ordena(); } finally { fs.rmSync(tmp, { force: true }); suelta(); haciendo.delete(sale); } })());
    try { await haciendo.get(sale); } catch { return f; }
  }
  try { return fs.statSync(sale).size < x.b ? sale : f; } catch { return f; }
}
// La puerta de servidor.mjs ya pidió la clave. En la oficina de equipo esta ruta no existe para nadie: Studio lee archivos de una sola persona (EQUIPO.md)
export async function rutaLamina(req, res, u, { lee: estado, manda, sirve, SEGURO, MIOS }) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return manda(res, 405, { error: 'Solo GET' }); const o = req.headers.origin, sitio = req.headers['sec-fetch-site'];
  if ((o && (req.publico ? o !== `https://${PUBLICO}` : !MIOS.has(o.replace(/^http:\/\//, '')))) || (sitio && !['same-origin', 'none'].includes(sitio))) return manda(res, 403, { error: 'Origen no permitido' });
  const q = u.searchParams, id = q.get('id') ?? '', n = q.get('n') ?? '', tipo = q.get('tipo') ?? 'grande'; if (!/^carrusel-[0-9a-f]{10}$/.test(id) || !/^[1-9]\d?$/.test(n) || Number(n) > MAX || !Object.hasOwn(ANCHO, tipo)) return manda(res, 400, { error: 'Datos no válidos' });
  if (!INDICE.has(id)) await estado(); const f = await liviana(id, Number(n), tipo); return f ? sirve(req, res, f, SEGURO) : manda(res, 404, { error: 'No está' });
}
