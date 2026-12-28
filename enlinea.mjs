// La oficina en línea (pestaña Oficina): dónde está el avatar del dueño y el chat común de la sala. Lo usan servidor.mjs y chat.mjs.
//   avatar.json   { sala, x, y, asiento, hasta, motivo, por: 'dueno' | 'agente', regla?, cuando }   asiento: en cuál está sentado (o null); hasta: ISO, solo en Focus
//                    modo 600, se reescribe entero (archivo temporal + rename)
//   sala.jsonl    { id, cuando, de: 'dueno' | 'agente', quien?, firma, texto }           modo 600, solo se agregan líneas
// El chat de la sala va en un archivo aparte y no en mensajes.jsonl: así ninguna escucha de un agente («chat.mjs esperar»), ningún contador de
// «sin leer» y ninguna llamada lo toma como un mensaje para ella. La sala tiene su propia escucha: «chat.mjs esperar --sala».
// Regla con el calendario: si ahora hay una reunión y nadie movió el avatar a mano en los últimos 30 minutos, va solo a Focus («En reunión»,
// sin el nombre de la reunión). Al terminar, si sigue ahí por la regla, vuelve al Lobby. Lee agenda.mjs sin cambiarlo.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { DIR, agentes, esId, limpio, sello, CON } from './mensajes.mjs'; import { DUENO } from './ajustes.mjs'; import { filtra } from './datos.mjs';
import { revisa, limpia } from './public/personaje.js';
import { SALAS, ESTADOS, LLEGADA, ASIENTO_DE, MAPA, salaEn, sala as laSala, asiento as elAsiento } from './public/iso-mapa.js';
export const AVATAR = path.join(DIR, 'avatar.json'), SALA = path.join(DIR, 'sala.jsonl'), LEIDOS = path.join(DIR, 'sala-leidos.json'), PERSONAJE = path.join(DIR, 'personaje.json');
export const MAX_SALA = 1000, MAX_MOTIVO = 80, MANO_MS = 30 * 60000;
const ULTIMOS = 200;

// ---------- los ajustes de esta oficina: config/oficina.json (OFICINA_CONFIG para probar con otro; hay un ejemplo en config/oficina.ejemplo.json). Se lee cada vez: cambiarlo no pide reiniciar.
//   equipoInterno: true muestra en el mapa al equipo interno de la marca (Productor, Revisor, Conector…). Sin archivo, o con otra cosa, no se muestra.
const CONFIG = process.env.OFICINA_CONFIG || path.join(path.dirname(new URL(import.meta.url).pathname), 'config/oficina.json');
export const ajustes = () => { let c = {}; try { c = JSON.parse(fs.readFileSync(CONFIG, 'utf8')) ?? {}; } catch {} return { equipoInterno: c.equipoInterno === true }; };

// ---------- el texto: sin correos, teléfonos ni RUT (los enlaces se dejan: filtra los saca, así que se comparan sin ellos)
export const sinDatos = (t) => { const s = String(t).replace(/https?:\/\/\S+/g, ' '); return filtra(s) === s; };
export const motivoOk = (m) => typeof m === 'string' && limpio(m).length <= MAX_MOTIVO && !/\n/.test(limpio(m)) && sinDatos(m);

// ---------- el avatar
const INICIO = () => { const [x, y] = LLEGADA.lobby; return { sala: 'lobby', x, y, asiento: null, hasta: null, motivo: '', por: 'dueno', cuando: null }; };
export function leeAvatar() { try { const a = JSON.parse(fs.readFileSync(AVATAR, 'utf8')); if (laSala(a.sala) && Number.isFinite(a.x) && Number.isFinite(a.y)) return { ...INICIO(), ...a }; } catch {} return INICIO(); }
function escribe(f, o) { fs.mkdirSync(DIR, { recursive: true }); const t = `${f}.${process.pid}.tmp`; fs.writeFileSync(t, `${JSON.stringify(o)}\n`, { mode: 0o600 }); fs.renameSync(t, f); }
export const vigente = (h) => Boolean(h) && Date.parse(h) > Date.now();
// mueve el avatar. Sin x, y: al asiento de la sala (Focus, Quincho, Patio) o a su punto de llegada. Devuelve { error } o el estado nuevo.
export function mueve(d) { const a = calcula(d); if (!a.error) escribe(AVATAR, a); return a; }
// lo mismo, sin guardar: valida y devuelve el estado nuevo. La oficina de equipo (vivo.mjs) guarda el de cada persona en su carpeta.
export function calcula({ sala, x, y, asiento = null, hasta = null, motivo = '', por, regla = null }) {
  const s = laSala(sala); if (!s) return { error: `No hay una sala «${String(sala).slice(0, 24)}». Hay: ${SALAS.map((z) => z.id).join(', ')}.` };
  if (!motivoOk(motivo)) return { error: `El motivo va en una línea, hasta ${MAX_MOTIVO} caracteres, sin correos, teléfonos ni RUT.` };
  if (hasta != null) { const t = typeof hasta === 'string' ? Date.parse(hasta) : NaN; if (s.id !== 'focus' || !(t > Date.now() && t < Date.now() + 864e5)) return { error: 'La hora va solo en Focus y dentro de las próximas 24 horas.' }; hasta = new Date(t).toISOString(); }
  if (x == null && y == null && asiento == null) asiento = ASIENTO_DE[s.id] ?? null;
  if (asiento != null) { const q = elAsiento(asiento); if (q?.sala !== s.id) return { error: 'Ese asiento no está en la sala.' }; ({ x, y } = q); }
  if (x == null && y == null) [x, y] = LLEGADA[s.id];
  else if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x >= MAPA.ancho || y >= MAPA.largo || salaEn(x, y)?.id !== s.id) return { error: 'Esa posición no está dentro de la sala.' };
  const a = { sala: s.id, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, asiento, hasta, motivo: limpio(motivo), por: por === 'agente' ? 'agente' : 'dueno', ...(regla ? { regla } : {}), cuando: sello() };
  return a;
}
// cómo se ve su personaje (personaje.json: solo lo que cambió del original, modo 600): vale para todas las pantallas y todas las poses
export const leePersonaje = () => { try { return limpia(JSON.parse(fs.readFileSync(PERSONAJE, 'utf8'))); } catch { return {}; } };
export function cambiaPersonaje(textos) { const r = revisa(textos); if (r.error) return r; const p = limpia({ ...leePersonaje(), ...r.cambios }); escribe(PERSONAJE, p); return { personaje: p, cambios: r.cambios }; }
export const paraPantalla = (a) => { const s = laSala(a.sala); return { ...a, personaje: leePersonaje(), nombre: s.nombre, estado: ESTADOS[s.estado] }; };
export const ejemploAvatar = () => paraPantalla({ ...INICIO(), cuando: '2000-01-01T09:00:00-03:00' });

// ---------- la regla de la reunión. reunionAhora: () => Promise<boolean>. Se revisa al leer y cada minuto mientras el servidor corre.
export async function aplicaRegla(reunionAhora) {
  let hay; try { hay = await reunionAhora(); } catch { return null; } if (hay == null) return null;   // sin calendario no se adivina
  const a = leeAvatar(), aMano = !a.regla && a.cuando && (Date.now() - Date.parse(a.cuando) < MANO_MS || a.sala === 'focus' && vigente(a.hasta));   // si dijo hasta qué hora está en Focus, se respeta
  if (hay && a.regla !== 'reunion' && !aMano) return mueve({ sala: 'focus', motivo: 'En reunión', por: 'agente', regla: 'reunion' });
  if (!hay && a.regla === 'reunion') return mueve({ sala: 'lobby', por: 'agente', regla: 'fin-reunion' });
  return null;
}

// ---------- el chat de la sala
// El número de cada línea (n) es el marcador de quien escucha, y nunca retrocede: cuando el archivo se recorta, su primera línea pasa a ser { "base": N }
// (las líneas que ya no están) y la cuenta sigue desde ahí.
const cabecera = (l) => { try { const c = JSON.parse(l); return c && typeof c === 'object' && c.id === undefined && Number.isSafeInteger(c.base) && c.base >= 0 ? c.base : null; } catch { return null; } };
export function leeSala() {
  let t; try { t = fs.readFileSync(SALA, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return { total: 0, base: 0, mensajes: [] }; throw e; }
  const L = t.split('\n'); L.pop(); const vistos = new Set(), mensajes = [], b = L.length ? cabecera(L[0]) : null, base = b ?? 0, salta = b == null ? 0 : 1;
  L.forEach((l, i) => { if (i < salta) return; let o; try { o = JSON.parse(l); } catch { return; } if (!o || !esId(o.id) || vistos.has(o.id) || !['dueno', 'agente', 'persona'].includes(o.de) || typeof o.texto !== 'string') return; vistos.add(o.id); mensajes.push({ n: base + i + 1 - salta, id: o.id, cuando: String(o.cuando), de: o.de, quien: o.quien ?? null, firma: String(o.firma ?? ''), texto: o.texto, ...(typeof o.persona === 'string' ? { persona: o.persona } : {}), ...(typeof o.agente === 'string' ? { agente: o.agente } : {}) }); });
  return { total: base + L.length - salta, base, mensajes };   // base: cuántas líneas ya salieron de la vista (están en sala-archivo/)
}
// El archivo no crece sin tope: al pasar 1 MB, lo viejo se guarda en sala-archivo/ (ninguna página lo muestra) y quedan a la vista las últimas 200 líneas.
export const TOPE_SALA = 1024 * 1024, QUEDAN_SALA = 200, ARCHIVO_SALA = path.join(DIR, 'sala-archivo');
// Los ids de lo archivado (los últimos 20.000: alcanza para dos rotaciones de mensajes cortos): si alguien reenvía un mensaje que ya salió de la vista, no se guarda de nuevo.
const IDS_ARCHIVO = path.join(ARCHIVO_SALA, 'ids-recientes.txt'), CUANTOS_IDS = 20000; let cacheIds = { k: '', v: new Set() };
export function yaArchivado(id) { let st; try { st = fs.statSync(IDS_ARCHIVO); } catch { return false; } const k = `${st.size}:${st.mtimeMs}`; if (cacheIds.k !== k) cacheIds = { k, v: new Set(fs.readFileSync(IDS_ARCHIVO, 'utf8').split('\n').filter(Boolean)) }; return cacheIds.v.has(id); }
const YA_ARCHIVADO = { repetido: true, archivado: true, mensaje: null };
function recortaSala() {
  const L = fs.readFileSync(SALA, 'utf8').split('\n'); if (L.at(-1) === '') L.pop(); const b = L.length ? cabecera(L[0]) : null, base = b ?? 0, lineas = b == null ? L : L.slice(1);
  const quedan = lineas.slice(-QUEDAN_SALA), van = lineas.slice(0, lineas.length - quedan.length); if (!van.length) return;
  fs.mkdirSync(ARCHIVO_SALA, { recursive: true, mode: 0o700 }); const f = path.join(ARCHIVO_SALA, `sala-${new Date().toISOString().replace(/[:.]/g, '-')}-${base + 1}-a-${base + van.length}.jsonl`);
  fs.writeFileSync(f, `${JSON.stringify({ base })}\n${van.join('\n')}\n`, { mode: 0o600 });
  let antes = []; try { antes = fs.readFileSync(IDS_ARCHIVO, 'utf8').split('\n').filter(Boolean); } catch {}
  const ids = [...antes, ...van.map((l) => { try { return JSON.parse(l).id; } catch { return null; } }).filter(esId)].slice(-CUANTOS_IDS), ti = `${IDS_ARCHIVO}.${process.pid}.tmp`; fs.writeFileSync(ti, `${ids.join('\n')}\n`, { mode: 0o600 }); fs.renameSync(ti, IDS_ARCHIVO);
  const tmp = `${SALA}.${process.pid}.tmp`; fs.writeFileSync(tmp, `${JSON.stringify({ base: base + van.length })}\n${quedan.join('\n')}\n`, { mode: 0o600 }); fs.renameSync(tmp, SALA);
}
export function agregaSala(o) {
  fs.mkdirSync(DIR, { recursive: true }); try { if (fs.statSync(SALA).size > TOPE_SALA) recortaSala(); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const fd = fs.openSync(SALA, 'a+', 0o600);
  try { const { size, mode } = fs.fstatSync(fd); if (mode & 0o077) fs.fchmodSync(fd, 0o600); let antes = ''; if (size) { const b = Buffer.alloc(1); fs.readSync(fd, b, 0, 1, size - 1); if (b[0] !== 10) antes = '\n'; } fs.writeSync(fd, `${antes}${JSON.stringify(o)}\n`); } finally { fs.closeSync(fd); }
}
// valida y guarda. quien: id de un agente anotado, o null si escribe el dueño. Devuelve { error } o { mensaje, repetido? }.
export function escribeSala({ id = crypto.randomUUID(), texto, quien = null, firma = null }) {
  const t = typeof texto === 'string' ? limpio(texto) : ''; if (!t) return { error: 'No llegó texto.' }; if (t.length > MAX_SALA) return { error: `Muy largo: el tope es ${MAX_SALA} caracteres.` };
  if (!sinDatos(t)) return { error: 'Trae un correo, un teléfono o un RUT, y esos no van en la sala.' };
  if (!esId(id)) return { error: 'Datos no válidos.' };
  let yo = null; if (quien != null) { yo = agentes().find((a) => a.id === quien); if (!yo) return { error: `No hay un agente «${String(quien).slice(0, 24)}» anotado.` }; }
  const ya = leeSala().mensajes.find((m) => m.id === id); if (ya) return ya.texto === t && ya.quien === quien ? { mensaje: ya, repetido: true } : { error: 'Ese mensaje ya existe con otro texto.', choque: true };
  if (yaArchivado(id)) return YA_ARCHIVADO;   // ya se guardó y salió de la vista: reenviarlo no lo duplica
  const m = { id, cuando: sello(), de: yo ? 'agente' : 'dueno', ...(yo ? { quien } : {}), firma: yo ? firma ?? yo.nombre : DUENO, texto: t };
  agregaSala(m); return { mensaje: m };
}
// lo que va a la pantalla: los mensajes después de la línea «desde» y quién está en línea (el dueño, más las sesiones que escuchan)
export function paraLaSala(desde = 0) {
  const v = leeSala(), d = desde > v.total ? 0 : desde, T = v.mensajes.filter((m) => m.n > d), M = T.slice(-ULTIMOS).map(({ n, ...m }) => m);
  const enLinea = [{ id: 'dueno', nombre: DUENO, cara: 'dueno' }, ...agentes().filter((a) => a.escucha).map((a) => ({ id: a.id, nombre: a.nombre, cara: a.id === CON ? 'agente' : null }))];
  // faltan: los que hay después de «desde» y no vienen acá (solo van los últimos). archivados: los que ya salieron de la vista (sala-archivo/, en la carpeta de datos).
  return { hasta: v.total, reinicia: desde > v.total, mensajes: M, faltan: T.length - M.length, archivados: Math.max(0, v.base - d), enLinea };
}
// la escucha de la sala, por agente: hasta qué línea leyó cada uno
export const leidos = () => { try { return JSON.parse(fs.readFileSync(LEIDOS, 'utf8')) ?? {}; } catch { return {}; } };
export function marcaLeido(id, n) { const L = leidos(); L[id] = n; escribe(LEIDOS, L); }

// Modo Grabar: una sala inventada
export const ejemploSala = () => ({ hasta: 6, reinicia: false, ejemplo: true, enLinea: [{ id: 'dueno', nombre: 'Tú', cara: 'dueno' }, { id: 'marca', nombre: 'Tu agente', cara: 'agente' }, { id: 'ej-agencia', nombre: 'Agencia', cara: null }, { id: 'ej-ventas', nombre: 'Ventas', cara: null }],
  mensajes: [
    ['dueno', null, 'Tú', '¡Buenos días, equipo! Hoy grabo a las 11 en el Studio.'], ['agente', 'marca', 'Productor', 'El guion está listo. ¡La última y nos vamos!'],
    ['agente', 'marca', 'Conector', '¡Saludé a 24 seguidores nuevos!'], ['agente', 'ej-agencia', 'Agencia', 'Dejé la propuesta lista para que la mires.'],
    ['agente', 'marca', 'Revisor', 'Revisé el reel. Está bueno, pero cambiaría el título.'], ['agente', 'marca', 'Tu agente', 'Anotado. Te aviso cuando entres a Focus.'],
  ].map(([de, quien, firma, texto], i) => ({ id: `00000000-0000-4000-8000-00000000000${i}`, cuando: `2000-01-01T09:0${i * 2}:00-03:00`, de, quien, firma, texto })) });

// ---------- las rutas. La puerta de servidor.mjs ya pidió la clave; recibe() revisa tipo, origen, tamaño y campos.
//   GET  /api/avatar[?grabar=1]       dónde está, su estado, el motivo, quién lo movió y cuándo
//   POST /api/avatar {sala, x?, y?, asiento?, hasta?, motivo?}   lo mueve el dueño desde la página (por: 'dueno')
//   GET  /api/sala?desde=N[&grabar=1]  los mensajes de la sala después de la línea N y quién está en línea
//   POST /api/sala {id, texto}         un mensaje del dueño
let reloj = null, ultimaRegla = 0, reunionFn = null;
export async function enLinea(req, res, u, ruta, { manda, recibe, reunionAhora }) {
  reunionFn ??= reunionAhora; reloj ??= setInterval(() => aplicaRegla(reunionFn).catch(() => {}), 60000); reloj.unref?.();
  const grabar = u.searchParams.get('grabar') === '1';
  if (ruta === '/api/avatar') {
    if (req.method === 'GET') { if (grabar) return manda(res, 200, ejemploAvatar()); if (Date.now() - ultimaRegla > 20000) { ultimaRegla = Date.now(); await aplicaRegla(reunionFn).catch(() => {}); } return manda(res, 200, paraPantalla(leeAvatar())); }
    if (req.method !== 'POST') return manda(res, 405, { error: 'Solo GET o POST' });
    const d = await recibe(req, res, ['sala', 'x', 'y', 'asiento', 'hasta', 'motivo'], 1024); if (!d) return;
    if (typeof d.sala !== 'string' || ['motivo', 'asiento', 'hasta'].some((k) => d[k] != null && typeof d[k] !== 'string') || ((d.x == null) !== (d.y == null))) return manda(res, 400, { error: 'Datos no válidos' });
    const a = mueve({ sala: d.sala, x: d.x, y: d.y, asiento: d.asiento ?? null, hasta: d.hasta ?? null, motivo: d.motivo ?? '', por: 'dueno' }); return a.error ? manda(res, 400, { error: a.error }) : manda(res, 200, paraPantalla(a));
  }
  if (req.method === 'GET') { const n = u.searchParams.get('desde') ?? '0'; if (!/^\d{1,9}$/.test(n)) return manda(res, 400, { error: 'Datos no válidos' }); return manda(res, 200, grabar ? ejemploSala() : paraLaSala(Number(n))); }
  if (req.method !== 'POST') return manda(res, 405, { error: 'Solo GET o POST' });
  const d = await recibe(req, res, ['id', 'texto'], 8192); if (!d) return;
  const r = escribeSala({ id: d.id, texto: d.texto }); return r.error ? manda(res, r.choque ? 409 : 400, { error: r.error }) : manda(res, 200, { ok: true, repetido: Boolean(r.repetido), mensaje: r.mensaje });
}

// ¿hay una reunión ahora? Con OFICINA_AGENDA_PRUEBA (un JSON [{ inicio, fin }] en ISO) se usa esa lista y no el calendario: solo para probar.
// Pide el día entero (el mismo rango que la pantalla Hoy): así usa la caché de 3 minutos de agenda.mjs y no vuelve a leer los calendarios cada vez.
export async function reunionAhoraDe({ getEventos, medianoche, fechaLocal, sumarDias }) {
  const ahora = Date.now(), prueba = process.env.OFICINA_AGENDA_PRUEBA;
  if (prueba) { const L = JSON.parse(fs.readFileSync(prueba, 'utf8')); return L.some((e) => Date.parse(e.inicio) <= ahora && ahora < Date.parse(e.fin)); }
  const hoy = fechaLocal(), { events, sinLeer } = await getEventos(medianoche(hoy), medianoche(sumarDias(hoy, 1)));
  const hay = events.some((e) => !e.isAllDay && Date.parse(e.start) <= ahora && ahora < Date.parse(e.end));
  return hay || !sinLeer.length ? hay : null;   // si no hay nada pero faltó leer una cuenta, no se sabe
}
