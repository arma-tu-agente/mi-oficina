// Subir videos, fotos y audios en su calidad original desde «Mi oficina» (WhatsApp los achica y no entrega más de 8 MB).
// Llega en pedazos y en orden; se guarda en <OFICINA_SUBIDAS>/<fecha>/. Nada de lo subido se vuelve a mostrar ni se ejecuta.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFile } from 'node:child_process'; import { SUBIDAS } from './ajustes.mjs';
// LIBRE: lo que tiene que quedar libre en el disco después de la subida (6 GB por defecto; con más margen rechaza hasta audios chicos).
export const PEDAZO = 16 * 1024 * 1024, TOPE = 1200 * 1024 * 1024, LIBRE = Number(process.env.OFICINA_LIBRE) || 6 * 1024 ** 3;   // OFICINA_LIBRE solo para pruebas
export const DIR = SUBIDAS, PARTES = path.join(DIR, '.partes');
const EXT = new Set(['.mov', '.mp4', '.m4v', '.m4a', '.mp3', '.wav', '.webm', '.ogg', '.jpg', '.jpeg', '.png', '.heic', '.webp', '.pdf']);
const dia = () => { const f = new Date(); return new Date(f - f.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const libre = () => { const s = fs.statfsSync(os.homedir()); return s.bavail * s.bsize; };
const mal = (codigo, error) => ({ codigo, cuerpo: { error } });
const mide = (f) => new Promise((ok) => execFile(process.env.OFICINA_FFPROBE || ['/opt/homebrew/bin/ffprobe', '/usr/local/bin/ffprobe', '/usr/bin/ffprobe'].find((f) => fs.existsSync(f)) || 'ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', f], { timeout: 15000 }, (e, s) => { try { const d = JSON.parse(s), v = d.streams?.[0]; ok({ ancho: v?.width ?? 0, alto: v?.height ?? 0, segundos: Math.round(Number(d.format?.duration) || 0) }); } catch { ok({}); } }));
// ¿llegó con sonido? -91 dB es el cero de 16 bits: una pieza callada siempre marca más. Sin pista de audio, un video tampoco se oye. Si no alcanza a medir (o no está ffmpeg), no dice nada.
// Y si trae sonido pero muy bajito, «bajo»: menos de −38 LUFS (una toma normal anda en −24).
const BAJO = -38, lufs = (t) => Number([...String(t).matchAll(/I:\s+(-?[\d.]+) LUFS/g)].at(-1)?.[1] ?? 0);
const FF = process.env.OFICINA_FFMPEG || ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg'].find((f) => fs.existsSync(f)) || 'ffmpeg', MEDIBLE = /\.(mov|mp4|m4v|webm|m4a|mp3|wav|ogg)$/i, oye = (f) => new Promise((ok) => { if (!MEDIBLE.test(f)) return ok({}); execFile(FF, ['-hide_banner', '-nostdin', '-protocol_whitelist', 'file', '-i', `file:${f}`, '-map', '0:a:0', '-vn', '-af', 'volumedetect,ebur128=framelog=quiet', '-f', 'null', '-'], { timeout: Number(process.env.OFICINA_OYE) || 20000, maxBuffer: 1e6 }, (e, so, se) => { const m = String(se).match(/max_volume: (-?[\d.]+|-inf) dB/); ok(m ? (m[1] === '-inf' || Number(m[1]) <= -90 ? { mudo: true } : lufs(se) < BAJO ? { bajo: true } : {}) : /matches no streams/.test(se) && /Stream #.*Video/.test(se) ? { mudo: true } : {}); }); });
const QUIETO = Number(process.env.OFICINA_QUIETO) || 45000, enCurso = new Map();   // QUIETO: si no llega nada en ese rato, la conexión se da por muerta (el teléfono se bloqueó o cambió de red)
export const desdeDe = (id, partes = PARTES) => { try { return fs.statSync(path.join(partes, id)).size; } catch { return 0; } };
// el nombre del archivo viaja en una cabecera, no en la dirección, que puede quedar en los registros de un proxy. En la dirección lo mandan solo los programas de antes
export const nombreDe = (req, u) => { const h = req.headers['x-nombre-archivo']; if (typeof h === 'string') try { return decodeURIComponent(h).slice(0, 400); } catch { return ''; } return u.searchParams.get('nombre') ?? ''; };
// Recibe un pedazo y lo pega donde quedó. Devuelve { codigo, cuerpo } para responder. También lo usa el chat (adjuntos), con su carpeta y su tope.
// Si se corta a la mitad, lo que alcanzó a llegar se conserva: vino en orden, y el que sigue parte desde ahí.
// vigente: ¿la sesión o la credencial sigue viva? Se pregunta después de recibir el pedazo.
export async function pedazo(req, u, { partes, tope, muyGrande, hayEspacio, sinEspacio, vigente = () => true }, alListo) {
  const q = u.searchParams, id = q.get('id') ?? '', total = Number(q.get('total')), desde = Number(q.get('desde')), largo = Number(req.headers['content-length']);
  if (!/^[0-9a-f]{32}$/.test(id) || !Number.isSafeInteger(total) || !Number.isSafeInteger(desde) || total < 1 || desde < 0 || !Number.isSafeInteger(largo) || largo < 1 || desde + largo > total) return mal(400, 'Datos no válidos');
  if (total > tope) return mal(413, muyGrande); if (largo > PEDAZO) return mal(413, 'Pedazo muy grande');
  if (!hayEspacio(total - desde)) return mal(507, sinEspacio);
  const parte = path.join(partes, id); while (enCurso.has(parte)) { const x = enCurso.get(parte); x.corta(); await x.fin; }   // el mismo archivo otra vez: la conexión anterior quedó colgada y manda la nueva
  let termina; const yo = { corta: () => { if (!yo.recibido) req.destroy(); }, fin: new Promise((ok) => { termina = ok; }), recibido: false }; enCurso.set(parte, yo);
  try {
    fs.mkdirSync(partes, { recursive: true, mode: 0o700 }); const hay = fs.existsSync(parte) ? fs.statSync(parte).size : 0;
    if (hay !== desde) return { codigo: 409, cuerpo: { error: 'Seguimos desde donde quedó', desde: hay } };
    const fd = fs.openSync(parte, 'a', 0o600); let n = 0, sobra = false, reloj; const late = () => { clearTimeout(reloj); reloj = setTimeout(() => req.destroy(), QUIETO); }; late();
    try { for await (const d of req) { late(); if (n + d.length > largo) { sobra = true; break; } fs.writeSync(fd, d); n += d.length; } } catch {} finally { clearTimeout(reloj); fs.closeSync(fd); } yo.recibido = true;
    if (sobra) { fs.truncateSync(parte, desde); return mal(400, 'Llegó más de lo que decía'); } if (n !== largo) return { codigo: 409, cuerpo: { error: 'Se cortó el pedazo', desde: desde + n } };
    if (!vigente()) { fs.truncateSync(parte, desde); return mal(401, 'Falta la clave'); }   // cerró la sesión mientras subía: ese pedazo no se guarda
    if (desde + largo < total) return { codigo: 200, cuerpo: { ok: true, desde: desde + largo } };
    return await alListo(parte, id, total);
  } finally { enCurso.delete(parte); termina(); }
}
export const sirveExt = (nombre) => EXT.has(path.extname(nombre).toLowerCase());
// el archivo entero, a su carpeta del día. alListo recibe { archivo, bytes, ancho, alto, segundos, mudo?, bajo? }
export async function completa(id, nombre, total, alListo) {
  const ext = path.extname(nombre).toLowerCase(), c = path.join(DIR, dia()); fs.mkdirSync(c, { recursive: true });
  const base = path.basename(nombre, path.extname(nombre)).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'archivo';
  const f = path.join(c, `${base}-${id.slice(0, 6)}${ext}`); fs.renameSync(path.join(PARTES, id), f); const m = { ...await mide(f), ...await oye(f) }; alListo({ archivo: f, bytes: total, ...m }); return { codigo: 200, cuerpo: { ok: true, listo: true, ...m } };
}
export const recibe = (req, u, nombre, alListo, vigente) => pedazo(req, u, { partes: PARTES, tope: TOPE, muyGrande: 'Pesa más de 1,2 GB', hayEspacio: (n) => libre() - n >= LIBRE, sinEspacio: 'Al computador le queda poco espacio. Avísale a tu agente.', vigente }, (parte, id, total) => completa(id, nombre, total, alListo));
export async function subir(req, u, extra = {}, vigente = () => true) {   // sin envío (una página abierta desde antes): se anota al llegar. extra: para qué pieza es y si es voz o video (lo resuelve piezas.mjs, nunca el navegador)
  const nombre = path.basename(nombreDe(req, u).normalize('NFC')); if (!sirveExt(nombre)) return mal(415, 'Ese tipo de archivo no lo recibo');
  return recibe(req, u, nombre, (m) => fs.appendFileSync(path.join(DIR, 'llegaron.jsonl'), `${JSON.stringify({ cuando: new Date().toISOString(), ...m, ...extra })}\n`, { mode: 0o600 }), vigente);
}
