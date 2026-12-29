// Los adjuntos del chat: imágenes, audios, videos cortos y PDF. Los usan servidor.mjs y equipo-rutas.mjs (lo que manda una persona) y chat.mjs (lo que manda un agente).
//   <carpeta>/<uuid>.<ext>   el archivo, modo 600. El nombre lo pone este programa; el original solo se muestra.
//   <carpeta>/<uuid>.json    su ficha: { id, ext, nombre, clase, mime, bytes, ancho?, alto?, segundos?, mini?, de, agente?, con?, cuando, usado, transcripcion? }
//   <carpeta>/<uuid>.txt     la transcripción, si es un audio de la persona. Se hace en el computador de la oficina (oido.py), nunca afuera.
// La carpeta: OFICINA_DATOS/adjuntos en la oficina de una persona; en la de equipo, cada persona tiene la suya (personas/<id>/adjuntos) y un archivo se busca solo ahí:
// el id de un archivo ajeno no existe para nadie más. Todas las funciones reciben «dir» al final; sin él, la de siempre.
// Qué es cada archivo se decide por su contenido, nunca por el nombre ni por lo que diga el navegador. Lista cerrada: SVG y HTML no entran por acá.
// Un agente (nunca una persona) puede mandar además un HTML chico con guardaHtml: snippet.mjs lo sirve aislado.
// Las fotos, videos y audios se guardan sin metadatos (ubicación, aparato, fecha): solo queda la orientación de la foto.
// Un archivo chico puede pedir una salida enorme (horas de silencio comprimido): por eso audio y video se preparan de a uno y por turnos, con tope de duración (2 horas), de tamaño (50 MB) y de tiempo (30 segundos),
// mirando antes el espacio del disco contra esa salida y borrando lo que se pase. En la oficina de equipo cada persona tiene además una cuota (CUOTA), que cuenta también lo que está a medias.
// Herramientas: ffmpeg y ffprobe para audio y video (sin ellas, esos archivos se rechazan con un mensaje claro). sips (solo macOS) para leer HEIC y hacer miniaturas: sin él, no hay HEIC ni miniatura.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFile } from 'node:child_process';
import { DIR, ADJ_CLASES, adjunto, esId, limpio, sello } from './mensajes.mjs'; import { filtra } from './datos.mjs'; import { NUBE } from './ajustes.mjs';
export const ADJ = path.join(DIR, 'adjuntos'), partesDe = (dir = ADJ) => path.join(dir, '.partes'), PARTES = partesDe(), TOPE = 25 * 1024 * 1024, MAX_ADJ = 5;
// OFICINA_PRUEBA_SALIDA_KB: solo para pruebas, y solo sirve para bajar el tope de la salida, nunca para subirlo
export const SALIDA_MAX = Math.min(2 * TOPE, (Number(process.env.OFICINA_PRUEBA_SALIDA_KB) || Infinity) * 1024), SEG_MAX = 2 * 3600, CUOTA = ((n) => (n > 0 && n <= 1024 * 1024 ? n : 1024))(Number(process.env.OFICINA_CUOTA_MB)) * 1048576, MAX_SEGMENTOS = 4096;   // OFICINA_CUOTA_MB: la cuota de archivos de cada persona en la oficina de equipo (1 GB)
const LIBRE = Number(process.env.OFICINA_LIBRE_CHAT) || (NUBE ? 0.25 : 5) * 1024 ** 3;   // piso del disco: 5 GB en tu computador; en la nube el volumen es solo de la oficina y basta con 256 MB. OFICINA_LIBRE_CHAT solo para pruebas
const busca = (n, v) => process.env[v] || [`/opt/homebrew/bin/${n}`, `/usr/local/bin/${n}`, `/usr/bin/${n}`].find((f) => fs.existsSync(f)) || null;
const FFMPEG = busca('ffmpeg', 'OFICINA_FFMPEG'), FFPROBE = busca('ffprobe', 'OFICINA_FFPROBE'), SIPS = fs.existsSync('/usr/bin/sips') ? '/usr/bin/sips' : null, DIA = 864e5, MAX_PIX = 120e6, MINI = 720;
const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', m4a: 'audio/mp4', mp3: 'audio/mpeg', wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm', pdf: 'application/pdf', html: 'text/html; charset=utf-8' };
const no = (codigo, texto) => Object.assign(new Error(texto), { codigo, claro: true });
// PLAZO: lo más que puede ocupar el turno una conversión. Pasado eso el programa se mata (SIGKILL: no lo puede ignorar) y el archivo se rechaza. OFICINA_PRUEBA_PLAZO_MS: solo para pruebas, y solo lo baja
export const PLAZO = Math.min(30000, Number(process.env.OFICINA_PRUEBA_PLAZO_MS) || Infinity);
const corre = (cmd, args, plazo = PLAZO) => new Promise((ok, mal) => execFile(cmd, args, { timeout: Math.max(1, Math.min(plazo, PLAZO)), killSignal: 'SIGKILL', maxBuffer: 1 << 20 }, (e, so) => (e ? mal(e) : ok(so))));
const LENTO = `Demoró más de ${Math.round(PLAZO / 1000)} segundos en prepararse. Mándalo más corto o en partes`, reloj = () => { const hasta = Date.now() + PLAZO; return () => hasta - Date.now(); };   // reloj(): lo que le queda al turno
// Una conversión a la vez (ffmpeg y sips), por turnos: cada carpeta tiene su fila (en la oficina de equipo, cada persona) y se atiende una de cada una, en ronda.
// Así quien manda muchos archivos no hace esperar a los demás más que un turno. Esperan hasta 12 en total y 6 por carpeta; después se rechazan.
const filas = new Map(), cuenta = new Map(), ronda = []; let enFila = 0, enTurno = null;   // ronda: las carpetas con algo esperando, en el orden en que les toca; enTurno: la carpeta que se atiende ahora
function deAUna(dir, f) {
  const mios = cuenta.get(dir) ?? 0; if (enFila >= 12 || mios >= 6) throw no(503, 'Hay muchos archivos preparándose. Prueba de nuevo en un momento'); enFila++; cuenta.set(dir, mios + 1);
  return new Promise((ok, mal) => { if (!filas.has(dir)) filas.set(dir, []); filas.get(dir).push({ f, ok, mal }); if (enTurno !== dir && !ronda.includes(dir)) ronda.push(dir); atiende(); });
}
function atiende() {
  if (enTurno !== null || !ronda.length) return; const dir = enTurno = ronda.shift(), t = filas.get(dir).shift();
  Promise.resolve().then(t.f).then(t.ok, t.mal).finally(() => {   // al terminar, su carpeta va al final de la ronda: primero pasan las que ya esperaban
    enFila--; const n = cuenta.get(dir) - 1; if (n > 0) cuenta.set(dir, n); else cuenta.delete(dir);
    if (filas.get(dir).length) ronda.push(dir); else filas.delete(dir); enTurno = null; atiende();
  });
}
const LARGO = 'Dura más de 2 horas. Mándalo en partes', MUCHOS = 'Esa imagen trae demasiados pedazos';   // MUCHOS: el mismo tope (MAX_SEGMENTOS) para JPG, PNG y WebP
const carpeta = (d) => { fs.mkdirSync(d, { recursive: true, mode: 0o700 }); return d; };
export function hayEspacio(bytes = 0, dir = ADJ) { carpeta(dir); const s = fs.statfsSync(dir); return s.bavail * s.bsize - bytes >= LIBRE; }
export const SIN_ESPACIO = 'Al computador de la oficina le quedan menos de 5 GB libres, así que no recibo archivos hasta hacer espacio. El texto sí sale.';

// ---------- qué es, mirando los primeros bytes
function porContenido(b) {
  const t = (a, z) => b.toString('latin1', a, z);
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'; if (t(0, 8) === '\x89PNG\r\n\x1a\n') return 'png'; if (/^GIF8[79]a$/.test(t(0, 6))) return 'gif';
  if (t(0, 4) === 'RIFF') return t(8, 12) === 'WEBP' ? 'webp' : t(8, 12) === 'WAVE' ? 'wav' : null;
  if (t(4, 8) === 'ftyp') { const m = t(8, 12); return /^(hei[cxms]|hev[cx]|mif1|msf1)$/.test(m) ? 'heic' : /^avi[fs]$/.test(m) ? null : 'mov'; }
  if (b.readUInt32BE(0) === 0x1a45dfa3) return t(0, 80).includes('webm') ? 'webm' : null;
  if (t(0, 4) === 'OggS') return 'ogg'; if (t(0, 5) === '%PDF-') return 'pdf'; if (t(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe6) === 0xe2)) return 'mp3'; return null;
}

// ---------- fotos: se copian solo los pedazos que hacen la imagen
function orientacion(s) {   // s: el bloque TIFF del EXIF
  try { const le = s.toString('latin1', 0, 2) === 'II', u16 = (p) => (le ? s.readUInt16LE(p) : s.readUInt16BE(p)), u32 = (p) => (le ? s.readUInt32LE(p) : s.readUInt32BE(p)), i = u32(4), n = u16(i);
    for (let k = 0; k < n; k++) { const p = i + 2 + k * 12; if (u16(p) === 0x0112) { const v = u16(p + 8); return v >= 1 && v <= 8 ? v : 1; } } } catch {} return 1;
}
const exifMinimo = (o) => { const b = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000100000000000000', 'hex'); b.writeUInt16LE(o, 28); return b; };
function fotoJpg(b) {
  const out = [b.subarray(0, 2)]; let i = 2, o = 0, imagen = false, vistos = 0;
  while (i < b.length) {
    if (++vistos > MAX_SEGMENTOS) throw no(422, MUCHOS);   // una foto normal trae decenas de segmentos; miles son para gastar memoria y tiempo
    if (b[i] !== 0xff) throw no(422, 'Esa foto viene dañada'); while (b[i + 1] === 0xff) i++; const m = b[i + 1];
    if (m === 0xd9) break; if (m === undefined || i + 4 > b.length) break; const n = b.readUInt16BE(i + 2), fin = i + 2 + n; if (n < 2 || fin > b.length) throw no(422, 'Esa foto viene cortada');
    if (m === 0xe1 && !o && b.toString('latin1', i + 4, i + 10) === 'Exif\0\0') o = orientacion(b.subarray(i + 10, fin));
    const queda = !((m >= 0xe1 && m <= 0xef) || m === 0xfe) || (m === 0xe2 && b.toString('latin1', i + 4, i + 15) === 'ICC_PROFILE') || (m === 0xee && b.toString('latin1', i + 4, i + 9) === 'Adobe');
    if (queda) out.push(b.subarray(i, fin)); i = fin;
    if (m === 0xda) { imagen = true; let j = i; while (j < b.length - 1 && !(b[j] === 0xff && b[j + 1] !== 0 && b[j + 1] !== 0xff && !(b[j + 1] >= 0xd0 && b[j + 1] <= 0xd7))) j++; if (j >= b.length - 1) j = b.length; out.push(b.subarray(i, j)); i = j; }
  }
  if (!imagen) throw no(422, 'Esa foto viene dañada'); out.push(Buffer.from([0xff, 0xd9]));   // lo que venga después del final (otras fotos, un video pegado) no se copia
  if (o > 1) out.splice(1, 0, exifMinimo(o)); return { datos: Buffer.concat(out), gira: o >= 5 };
}
function fotoPng(b) {
  const out = [b.subarray(0, 8)], SI = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'cICP', 'sBIT', 'bKGD', 'pHYs', 'acTL', 'fcTL', 'fdAT']); let i = 8, fin = false, vistos = 0;
  while (i + 12 <= b.length && !fin) { if (++vistos > MAX_SEGMENTOS) throw no(422, MUCHOS); const n = b.readUInt32BE(i), t = b.toString('latin1', i + 4, i + 8), z = i + 12 + n; if (z > b.length) break; if (SI.has(t)) out.push(b.subarray(i, z)); fin = t === 'IEND'; i = z; }
  if (!fin) throw no(422, 'Esa imagen viene cortada'); return { datos: Buffer.concat(out) };
}
function fotoWebp(b) {
  const out = [Buffer.from('WEBP')]; let i = 12, vistos = 0;
  while (i + 8 <= b.length) { if (++vistos > MAX_SEGMENTOS) throw no(422, MUCHOS); const t = b.toString('latin1', i, i + 4), n = b.readUInt32LE(i + 4), z = i + 8 + n + (n & 1); if (i + 8 + n > b.length) throw no(422, 'Esa imagen viene cortada');
    if (['VP8X', 'VP8 ', 'VP8L', 'ALPH', 'ANIM', 'ANMF', 'ICCP'].includes(t)) { const c = Buffer.from(b.subarray(i, Math.min(z, b.length))); if (t === 'VP8X') c[8] &= ~0x0c; out.push(c); } i = z; }
  const c = Buffer.concat(out), cab = Buffer.alloc(8); cab.write('RIFF'); cab.writeUInt32LE(c.length, 4); return { datos: Buffer.concat([cab, c]) };
}
const escribe = (f, d) => fs.writeFileSync(f, d, { mode: 0o600, flag: 'wx' });
// el tamaño de una imagen, leído de sus propios bytes (ya limpios): no depende de ningún programa de afuera
function medidasDe(b, t) {
  let w = 0, h = 0;
  try {
    if (t === 'png') { w = b.readUInt32BE(16); h = b.readUInt32BE(20); }
    else if (t === 'gif') { w = b.readUInt16LE(6); h = b.readUInt16LE(8); }
    else if (t === 'jpg') { for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xff) break; const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) { h = b.readUInt16BE(i + 5); w = b.readUInt16BE(i + 7); break; } if (m === 0xda) break; i += 2 + b.readUInt16BE(i + 2); } }
    else if (t === 'webp') { for (let i = 12; i + 8 <= b.length;) { const c = b.toString('latin1', i, i + 4), n = b.readUInt32LE(i + 4), d = i + 8;
      if (c === 'VP8X') { w = 1 + b.readUIntLE(d + 4, 3); h = 1 + b.readUIntLE(d + 7, 3); break; } if (c === 'VP8 ') { w = b.readUInt16LE(d + 6) & 0x3fff; h = b.readUInt16LE(d + 8) & 0x3fff; break; }
      if (c === 'VP8L') { const v = b.readUInt32LE(d + 1); w = 1 + (v & 0x3fff); h = 1 + ((v >> 14) & 0x3fff); break; } i = d + n + (n & 1); } }
  } catch {}
  if (!w || !h) throw no(422, 'No pude leer esa imagen'); if (w * h > MAX_PIX) throw no(413, 'Esa imagen es demasiado grande (más de 120 megapíxeles)'); return [w, h];
}

async function foto(origen, tipo, id, basura, dir) {
  let f = origen, t = tipo; const queda = reloj();
  if (t === 'heic') { if (!SIPS) throw no(415, 'Las fotos HEIC no las puedo leer en este computador. Mándala como JPG o PNG.'); { let m; try { m = await corre(SIPS, ['-g', 'pixelWidth', '-g', 'pixelHeight', f], 15000); } catch (e) { throw e.killed ? no(422, LENTO) : no(422, 'No pude leer esa foto'); } const w = Number(m.match(/pixelWidth: (\d+)/)?.[1]), h = Number(m.match(/pixelHeight: (\d+)/)?.[1]); if (!w || !h) throw no(422, 'No pude leer esa foto'); if (w * h > MAX_PIX) throw no(413, 'Esa imagen es demasiado grande (más de 120 megapíxeles)'); } const j = path.join(dir, `.${id}.heic.jpg`); basura.push(j); try { await corre(SIPS, ['-s', 'format', 'jpeg', '-s', 'formatOptions', '88', f, '--out', j], queda()); } catch (e) { throw e.killed ? no(422, LENTO) : no(422, 'No pude leer esa foto'); } f = j; t = 'jpg'; }   // los navegadores que no son Safari no muestran HEIC
  const b = fs.readFileSync(f), r = t === 'jpg' ? fotoJpg(b) : t === 'png' ? fotoPng(b) : t === 'webp' ? fotoWebp(b) : { datos: b }, final = path.join(dir, `${id}.${t}`); basura.push(final); escribe(final, r.datos);
  let [ancho, alto] = medidasDe(r.datos, t); if (r.gira) [ancho, alto] = [alto, ancho]; let mini = false;
  if (SIPS && t !== 'gif' && r.datos.length > 350 * 1024 && queda() > 1000) {   // la miniatura es comodidad: si falla o ya no queda tiempo del turno, se muestra la foto entera
    const crudo = path.join(dir, `.${id}.mini`), e = t === 'jpg' ? 'jpg' : 'png'; basura.push(crudo);
    try { await corre(SIPS, ['-Z', String(MINI), '-s', 'format', e === 'jpg' ? 'jpeg' : 'png', final, '--out', crudo], queda()); const m = fs.readFileSync(crudo), l = (e === 'jpg' ? fotoJpg(m) : fotoPng(m)).datos; if (l.length < r.datos.length) { const fm = path.join(dir, `${id}.mini.${e}`); basura.push(fm); escribe(fm, l); mini = e; } } catch {}
  }
  return { ext: t, clase: 'imagen', ancho, alto, ...(mini ? { mini } : {}) };
}
// audio y video: se rehace el envase sin metadatos. ffmpeg y ffprobe abren solo este archivo y con el formato ya decidido: un archivo tramposo no los hace leer otro ni salir a internet.
async function sonido(origen, tipo, id, basura, dir) {
  if (!FFMPEG || !FFPROBE) throw no(415, 'En este computador falta ffmpeg, así que no recibo audios ni videos. Sí recibo imágenes y PDF.');
  const fmt = { mov: 'mov', webm: 'matroska', ogg: 'ogg', mp3: 'mp3', wav: 'wav' }[tipo], entra = ['-protocol_whitelist', 'file', '-f', fmt, '-i', `file:${origen}`], queda = reloj(); let d;
  try { d = JSON.parse(await corre(FFPROBE, ['-v', 'error', ...entra, '-show_entries', 'stream=codec_type,codec_name:stream_disposition=attached_pic:format=duration', '-of', 'json'], 10000)); } catch (e) { throw e.killed ? no(422, LENTO) : no(422, 'No pude leer ese archivo'); }
  if (Number(d.format?.duration) > SEG_MAX) throw no(413, LARGO);   // lo que el archivo dice de sí mismo ahorra el trabajo; si miente, igual lo cortan -t y -fs
  const v = d.streams?.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic), a = d.streams?.find((s) => s.codec_type === 'audio'); if (!v && !a) throw no(422, 'Ese archivo no trae sonido ni imagen');
  if (v && !['h264', 'hevc', 'av1', 'vp8', 'vp9'].includes(v.codec_name)) throw no(415, 'Ese tipo de video no lo recibo. Sirven MP4, MOV y WebM.');
  // un WAV sigue siendo WAV solo si adentro trae PCM: con otro códec (FLAC, por ejemplo) pasarlo a PCM lo puede inflar miles de veces, así que va a M4A
  const webm = v && tipo === 'webm', ext = v ? (webm ? 'webm' : 'mp4') : tipo === 'mp3' || (tipo === 'wav' && /^pcm_/.test(a.codec_name ?? '')) ? tipo : 'm4a', final = path.join(dir, `${id}.${ext}`), sirve = webm ? ['opus', 'vorbis'] : ext === 'mp3' ? ['mp3'] : ext === 'wav' ? [] : ['aac'];
  const audio = !a ? [] : ['-map', '0:a:0', ...(sirve.includes(a.codec_name) ? ['-c:a', 'copy'] : ext === 'wav' ? ['-c:a', 'pcm_s16le'] : ext === 'mp3' ? ['-c:a', 'libmp3lame'] : webm ? ['-c:a', 'libopus'] : ['-c:a', 'aac', '-b:a', '96k'])];
  if (!hayEspacio(SALIDA_MAX, dir)) throw no(507, SIN_ESPACIO);   // el piso del disco se mira contra lo más que puede pesar la salida, no contra lo que llegó
  basura.push(final); escribe(final, '');
  try { await corre(FFMPEG, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', ...entra, ...(v ? ['-map', '0:v:0', '-c:v', 'copy', ...(v.codec_name === 'hevc' ? ['-tag:v', 'hvc1'] : [])] : []), ...audio, '-map_metadata', '-1', '-map_chapters', '-1', '-fflags', '+bitexact', ...(['mp4', 'm4a'].includes(ext) ? ['-movflags', '+faststart'] : []), '-t', String(SEG_MAX), '-fs', String(SALIDA_MAX + 65536), '-f', { m4a: 'ipod' }[ext] ?? ext, final], queda()); } catch (e) { throw e.killed ? no(422, LENTO) : no(422, 'No pude leer ese archivo'); }   // el turno entero (medir y convertir) no pasa de PLAZO
  if (fs.statSync(final).size > SALIDA_MAX) throw no(413, 'Al prepararlo pasa de 50 MB. Mándalo más corto');   // ffmpeg ya se detuvo ahí (-fs); lo que quedó se borra
  let m = {}; try { const p = JSON.parse(await corre(FFPROBE, ['-v', 'error', '-protocol_whitelist', 'file', '-show_entries', 'stream=width,height:stream_side_data=rotation:format=duration', '-of', 'json', `file:${final}`], Math.max(2000, queda()))), s = p.streams?.find((x) => x.width), g = Math.abs(Number(s?.side_data_list?.find((x) => x.rotation != null)?.rotation ?? 0)) % 180 === 90; m = { segundos: Math.max(1, Math.round(Number(p.format?.duration) || 0)), ...(s ? { ancho: g ? s.height : s.width, alto: g ? s.width : s.height } : {}) }; } catch {}
  if (m.segundos >= SEG_MAX) throw no(413, LARGO);   // ffmpeg lo cortó ahí (-t): antes que guardarlo a medias sin decirlo, no se recibe
  return { ext, clase: v ? 'video' : 'audio', ...m };
}

// ---------- guardar uno. «origen» no se toca: quien llama lo borra si era suyo.
const nombreLimpio = (s, ext) => { const p = path.basename(limpio(filtra(limpio(s)).replace(/•••/g, '')).replace(/[\n\\/:*?"<>|]+/g, ' ')), base = p.slice(0, p.length - path.extname(p).length).replace(/^[.\s]+/, '').trim().slice(0, 80) || 'archivo'; return `${base}.${ext}`; };
const ficha = (id, dir = ADJ) => path.join(dir, `${id}.json`);
const anota = (x, dir = ADJ) => { const t = `${ficha(x.id, dir)}.tmp${process.pid}`; fs.writeFileSync(t, JSON.stringify(x), { mode: 0o600 }); fs.renameSync(t, ficha(x.id, dir)); return x; };
// de: 'dueno' (una persona) o 'agente'. extra: lo que se anota además en la ficha ({ agente } en la oficina de equipo). transcribir: si un audio de una persona queda esperando su transcripción.
export async function guarda(origen, nombre, de, clase = null, { dir = ADJ, extra = {}, transcribir = true } = {}) {
  const st = fs.statSync(origen); if (!st.isFile() || !st.size) throw no(422, 'Ese archivo está vacío'); if (st.size > TOPE) throw no(413, 'Pesa más de 25 MB'); if (!hayEspacio(st.size, dir)) throw no(507, SIN_ESPACIO);
  const b = Buffer.alloc(80), fd = fs.openSync(origen, 'r'); try { fs.readSync(fd, b, 0, 80, 0); } finally { fs.closeSync(fd); }
  const tipo = porContenido(b); if (!tipo) throw no(415, 'Ese tipo de archivo no lo recibo. Sirven imágenes (JPG, PNG, WebP, GIF, HEIC), audios, videos MP4, MOV o WebM y PDF.');
  const id = crypto.randomUUID(), basura = []; let ok = false;
  try {
    let r; if (tipo === 'pdf') { const f = path.join(dir, `${id}.pdf`); basura.push(f); fs.copyFileSync(origen, f, fs.constants.COPYFILE_EXCL); fs.chmodSync(f, 0o600); r = { ext: 'pdf', clase: 'pdf' }; }
    else r = ['jpg', 'png', 'webp', 'gif', 'heic'].includes(tipo) ? await (SIPS && (tipo === 'heic' || st.size > 350 * 1024) ? deAUna(dir, () => foto(origen, tipo, id, basura, dir)) : foto(origen, tipo, id, basura, dir)) : await deAUna(dir, () => sonido(origen, tipo, id, basura, dir));
    for (const f of basura) if (!path.basename(f).startsWith('.') && fs.statSync(f, { throwIfNoEntry: false })?.size > SALIDA_MAX) throw no(413, 'Al prepararlo pasa de 50 MB');
    if (clase && r.clase !== clase) throw no(415, `Eso no es ${{ imagen: 'una imagen', audio: 'un audio' }[clase]}, es ${{ imagen: 'una imagen', audio: 'un audio', video: 'un video', pdf: 'un PDF' }[r.clase]}`);
    const x = anota({ id, ...r, nombre: nombreLimpio(nombre, r.ext), mime: MIME[r.ext], bytes: fs.statSync(path.join(dir, `${id}.${r.ext}`)).size, de, ...extra, cuando: sello(), usado: null, ...(r.clase === 'audio' && de === 'dueno' && transcribir ? { transcripcion: { estado: 'en curso' } } : {}) }, dir); ok = true; return x;
  } finally { for (const f of basura) if (!ok || path.basename(f).startsWith('.')) fs.rmSync(f, { force: true }); }
}
export const TOPE_HTML = 300 * 1024;
export function guardaHtml(origen, prohibido, { dir = ADJ, extra = {} } = {}) {   // prohibido(texto): el motivo si lo que se lee no puede ir en pantalla. Devuelve { ficha, afuera }: lo que pide de internet, que no va a cargar
  const st = fs.statSync(origen); if (!st.isFile() || !st.size) throw no(422, 'Ese archivo está vacío'); if (st.size > TOPE_HTML) throw no(413, 'Pesa más de 300 KB'); if (!hayEspacio(st.size, dir)) throw no(507, SIN_ESPACIO);
  let s; try { s = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(origen)); } catch { throw no(415, 'Eso no es un HTML en UTF-8'); } if (!/<[a-z][^>]*>/i.test(s) || s.includes('\0')) throw no(415, 'Eso no es HTML');
  return guardaTextoHtml(s, path.basename(origen, path.extname(origen)), prohibido, { dir, extra });
}
export function guardaTextoHtml(s, nombre, prohibido, { dir = ADJ, extra = {} } = {}) {   // el mismo, cuando el HTML lo armó la oficina (decisiones.mjs) y no viene de un archivo
  const bytes = Buffer.byteLength(s); if (bytes > TOPE_HTML) throw no(413, 'Pesa más de 300 KB'); if (!hayEspacio(bytes, dir)) throw no(507, SIN_ESPACIO);
  const titulo = limpio((s.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? nombre).replace(/&[a-z#0-9]+;/gi, ' ')).replace(/\s+/g, ' ').slice(0, 60) || 'sin título';
  const seLee = s.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/data:[^"')\s]+/g, ' '), textos = `${titulo} · ${seLee.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' · ')} · ${[...seLee.matchAll(/(?:data-responde|title|alt|aria-label)\s*=\s*("[^"]*"|'[^']*')/gi)].map((m) => m[1]).join(' · ')}`, por = prohibido(textos); if (por) throw no(422, por);
  const afuera = [...new Set([...[...s.matchAll(/(?:\b(?:src|srcset|href|action|poster|data)\s*=\s*["']?|url\(\s*["']?|@import\s+["']?|\b(?:fetch|WebSocket|EventSource|import)\(\s*["'`])((?:https?:|wss?:)?\/\/[^"'`)\s>]+)/gi)].map((m) => m[1].slice(0, 80)), ...(/<form\b/i.test(s) ? ['un <form> (no se puede enviar)'] : []), ...(/<iframe\b/i.test(s) ? ['un <iframe>'] : [])])];
  const id = crypto.randomUUID(), f = path.join(dir, `${id}.html`); carpeta(dir); escribe(f, s); return { ficha: anota({ id, ext: 'html', clase: 'html', nombre: titulo, mime: MIME.html, bytes, de: 'agente', ...extra, cuando: sello(), usado: null }, dir), afuera };
}
export const lee = (id, dir = ADJ) => { if (!esId(id)) return null; try { const x = JSON.parse(fs.readFileSync(ficha(id, dir), 'utf8')); return x.id === id && MIME[x.ext] && ADJ_CLASES.includes(x.clase) ? x : null; } catch { return null; } };
export const rutaDe = (x, mini = false, dir = ADJ) => path.join(dir, mini && ['jpg', 'png'].includes(x.mini) ? `${x.id}.mini.${x.mini}` : `${x.id}.${x.ext}`);
export const paraMensaje = (x) => adjunto(x);   // lo que viaja dentro del mensaje
// ---------- cuánto ocupa una carpeta de archivos (con lo que está a medias, las miniaturas y las transcripciones) y cómo se libera
export function ocupa(dir = ADJ) { let bytes = 0, archivos = 0; const mira = (d) => { let L = []; try { L = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of L) { if (e.isDirectory()) mira(path.join(d, e.name)); else try { bytes += fs.statSync(path.join(d, e.name)).size; archivos++; } catch {} } }; mira(dir); return { bytes, archivos }; }
export const MAX_ARCHIVOS = 20000;   // junto con la cuota en bytes: miles de archivos mínimos también llenan un disco y hacen lenta la cuenta
export const pasaCuota = (dir, cuota, mas = 0) => { if (!cuota) return false; const o = ocupa(dir); return o.bytes + mas > cuota || o.archivos > MAX_ARCHIVOS; };
export const SIN_CUOTA = (cuota = CUOTA) => `Se llenó el espacio de este chat (${cuota >= 2 ** 30 ? `${Math.round(cuota / 2 ** 30)} GB` : `${Math.round(cuota / 2 ** 20)} MB`} por persona). Para liberar espacio, la persona abre «Tu cuenta» en la oficina (el botón con su nombre) y borra sus archivos antiguos; los mensajes que se ven quedan.`;
export function borra(id, dir = ADJ) { if (!esId(id)) return; let L = []; try { L = fs.readdirSync(dir); } catch {} for (const m of L) if (m.startsWith(`${id}.`) || m.startsWith(`.${id}.`)) fs.rmSync(path.join(dir, m), { force: true }); }
// borra los archivos de más de «dias» días (0: todos) y lo que quedó a medias hace más de 2 minutos. Los mensajes siguen; donde iba el archivo, el chat dice que ya no está.
export function libera(dias, dir = ADJ) {
  const antes = ocupa(dir).bytes; let L = [], borrados = 0; try { L = fs.readdirSync(dir); } catch {}
  for (const n of L) if (n.endsWith('.json')) { const x = lee(n.slice(0, -5), dir); if (x && Date.now() - Date.parse(x.cuando) >= dias * DIA) { borra(x.id, dir); borrados++; } }
  try { for (const n of fs.readdirSync(partesDe(dir))) { const f = path.join(partesDe(dir), n); if (Date.now() - fs.statSync(f).mtimeMs > 120000) fs.rmSync(f, { force: true }); } } catch {}
  const o = ocupa(dir); return { borrados, liberado: Math.max(0, antes - o.bytes), ...o };
}
export const usa = (id, mensaje, dir = ADJ, extra = {}) => { const x = lee(id, dir); if (x && !x.usado) anota({ ...x, ...extra, usado: mensaje }, dir); };   // extra: en la oficina de equipo, { con }: de qué conversación quedó siendo
// los que se subieron pero nunca se mandaron, al día siguiente se borran
export function barre(dir = ADJ) {
  let L = []; try { L = fs.readdirSync(dir); } catch { return; }
  for (const n of L) if (n.endsWith('.json')) { const x = lee(n.slice(0, -5), dir); if (x && !x.usado && Date.now() - Date.parse(x.cuando) > DIA) for (const m of L) if (m.startsWith(`${x.id}.`)) fs.rmSync(path.join(dir, m), { force: true }); }
  try { for (const n of fs.readdirSync(partesDe(dir))) { const f = path.join(partesDe(dir), n); if (Date.now() - fs.statSync(f).mtimeMs > DIA) fs.rmSync(f, { force: true }); } } catch {}
}

// ---------- transcripciones, de a una. transcribe(archivo) la pone el servidor (llamada.mjs): el mismo oído de la llamada, en el computador de la oficina.
const cola = []; let andando = false;
export function transcribe(id, conQue, dir = ADJ, alTerminar = null) { if (!cola.some((c) => c.id === id && c.dir === dir)) cola.push({ id, dir, alTerminar }); if (!andando) sigue(conQue); }
async function sigue(conQue) {
  andando = true;
  while (cola.length) { const { id, dir, alTerminar } = cola.shift(), x = lee(id, dir); if (!x || x.transcripcion?.estado !== 'en curso') continue; let t;
    try { const r = await conQue(rutaDe(x, false, dir)); escribeTxt(id, r.texto, dir); t = { estado: r.texto ? 'lista' : 'vacía', ms: r.ms }; } catch (e) { console.error(new Date().toISOString(), 'transcripción:', String(e.message).slice(0, 200)); t = { estado: 'falló', por: e.codigo === 507 ? 'al computador le falta espacio o memoria' : 'no pude transcribirlo' }; }
    const y = lee(id, dir); if (y) anota({ ...y, transcripcion: t }, dir); else borra(id, dir);   // lo borraron mientras se transcribía: no queda el texto suelto
    try { alTerminar?.(); } catch {} }
  andando = false;
}
const escribeTxt = (id, t, dir) => { const f = path.join(dir, `${id}.txt`); fs.writeFileSync(`${f}.tmp`, `${t}\n`, { mode: 0o600 }); fs.renameSync(`${f}.tmp`, f); };
export const textoDe = (id, dir = ADJ) => { try { return fs.readFileSync(path.join(dir, `${id}.txt`), 'utf8').trim(); } catch { return ''; } };
export function retoma(conQue, dir = ADJ) { let L = []; try { L = fs.readdirSync(dir); } catch {} for (const n of L) if (n.endsWith('.json')) { const x = lee(n.slice(0, -5), dir); if (x?.transcripcion?.estado === 'en curso') transcribe(x.id, conQue, dir); } }   // si el servidor se reinició a medio camino
