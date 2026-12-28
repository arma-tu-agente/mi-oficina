// Agenda de «Mi oficina»: el día y la semana, con los bloques del ritmo diario, tus reuniones y las notas del día.
// SOLO LECTURA de reuniones: las lee de un archivo JSON que deja tu agente (OFICINA_EVENTOS, por defecto <OFICINA_FUENTES>/agenda/eventos.json).
// Así la oficina no necesita claves de ningún calendario: tu agente las tiene, lee tus calendarios y escribe ese archivo. Forma en LEEME.md, «La agenda».
// Lo único que escribe: las notas del día, en una base SQLite dentro de la carpeta de datos de la oficina.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { DATOS, FUENTES } from './ajustes.mjs'; import { delEvento, rutaAvisos } from './avisos.mjs';   // avisos.mjs: el «¡Reunión en 2 minutos!»
const sqlite = await import('node:sqlite').catch(() => null);   // viene con Node 22.13 o más; si faltara, solo las notas quedan «sin leer»
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RUTA = {
  eventos: process.env.OFICINA_EVENTOS || path.join(FUENTES, 'agenda/eventos.json'),
  notas: process.env.OFICINA_NOTAS_DB || path.join(DATOS, 'agenda/notas.sqlite'),
};
const registra = (que, e) => console.error(new Date().toISOString(), `agenda: ${que}:`, String(e?.message ?? e).slice(0, 300));   // nunca el objeto entero: solo el mensaje

// ---------- los bloques del ritmo diario: config/bloques.json (el tuyo, fuera de git) o, si no está, config/bloques.ejemplo.json
let CONFIG = { timezone: 'America/Santiago', focos: {}, origenes: {}, bloques: [] };
for (const f of ['config/bloques.json', 'config/bloques.ejemplo.json']) { try { CONFIG = { ...CONFIG, ...JSON.parse(fs.readFileSync(path.join(AQUI, f), 'utf8')) }; break; } catch (e) { if (e.code !== 'ENOENT') registra(`${f} sin leer`, e); } }
const ZONA = process.env.OFICINA_ZONA || CONFIG.timezone, FOCOS = CONFIG.focos, BLOQUES = CONFIG.bloques, ORIGEN = CONFIG.origenes ?? {};
const fFecha = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }), fHora = new Intl.DateTimeFormat('en-GB', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fPartes = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const fLarga = new Intl.DateTimeFormat('es-CL', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }), fCorta = new Intl.DateTimeFormat('es-CL', { timeZone: 'UTC', day: 'numeric', month: 'long' }), fDia = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, weekday: 'short', day: 'numeric' });
/** Día (YYYY-MM-DD) y hora (HH:MM) en tu zona (config), sin depender de la zona del computador. */
export const fechaLocal = (d = new Date()) => fFecha.format(new Date(d));
export const horaLocal = (d) => fHora.format(new Date(d));
const num = (f) => f.split('-').map(Number), comoUTC = (f) => { const [a, m, d] = num(f); return new Date(Date.UTC(a, m - 1, d, 12)); };
export const sumarDias = (f, n) => { const [a, m, d] = num(f); return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10); };
export const diaSemana = (f) => comoUTC(f).getUTCDay();
export const esFecha = (f) => typeof f === 'string' && /^20\d\d-\d\d-\d\d$/.test(f) && sumarDias(f, 0) === f;
// El instante de una hora de reloj en tu zona: se usa el desfase real de ese día, así el cambio de horario no corre el día una hora.
function instanteLocal(a, m, d, h = 0, mi = 0, s = 0) {
  const quiero = Date.UTC(a, m - 1, d, h, mi, s); let t = quiero + 3 * 36e5;
  for (let i = 0; i < 3; i++) { const p = Object.fromEntries(fPartes.formatToParts(new Date(t)).map((x) => [x.type, Number(x.value)])); t -= Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - quiero; }
  return new Date(t);
}
export const medianoche = (f) => instanteLocal(...num(f));
export const ahoraLocal = (d = new Date()) => { const fecha = fechaLocal(d); return { fecha, hhmm: horaLocal(d), weekday: diaSemana(fecha) }; };
export const minutosDe = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
/** true si la hora local de un evento cae dentro de [bloque.inicio, bloque.fin). */
const eventoEnBloque = (hora, b) => hora >= b.inicio && hora < b.fin;
const tituloBloque = (b, dia) => (b.porDia?.[String(dia)] ? `${b.titulo} · ${b.porDia[String(dia)]}` : b.titulo);
export function bloquesConEstado(dia, hhmm, bloques = BLOQUES) {
  const now = minutosDe(hhmm);
  return bloques.map((b) => { const ini = minutosDe(b.inicio), fin = minutosDe(b.fin), activo = now >= ini && now < fin; return { ...b, tituloDia: tituloBloque(b, dia), activo, pasado: now >= fin, minutosRestantes: activo ? fin - now : null }; });
}
const esDiaHabil = (dia) => dia >= 1 && dia <= 5;
// el lunes de la semana de un día; el domingo cuenta para la semana que termina
const lunesDe = (f) => { const d = diaSemana(f); return sumarDias(f, d === 0 ? -6 : 1 - d); };

// ---------- de qué calendario viene cada cosa: «origenes» en config (los colores van en agenda.css, por nombre de origen)
const etiquetaOrigenes = (e, N = ORIGEN) => (e.origenes?.length > 1 ? e.origenes : [e.origin]).map((o) => N[o] ?? o).join(' + ');

// ---------- las reuniones, desde el archivo que deja tu agente. Dos formas, se pueden juntar:
//   { "eventos": [{ "id"?, "titulo", "inicio": ISO, "fin": ISO, "origen", "todoElDia"?, "enlace"?: "https://…", "invitados"?: [{ "nombre", "tu"?, "acepto"? }] }],
//     "semana":  { "1": [["10:00", "10:45", "Reunión de avance", "cliente", ["Ana", "Tomás"]]], … } }   ← una semana tipo, por día (0 = domingo); sirve de ejemplo
let leido = { k: null, v: null };
function archivo() {
  let s; try { s = fs.statSync(RUTA.eventos); } catch { return null; }
  const k = `${s.ino}:${s.size}:${s.mtimeMs}`; if (leido.k === k) return leido.v;
  let v = null; try { v = JSON.parse(fs.readFileSync(RUTA.eventos, 'utf8')); } catch (e) { registra('eventos sin leer', e); }
  leido = { k, v }; return v;
}
const iso = (x) => { const t = new Date(x); return Number.isNaN(+t) ? null : t.toISOString(); };
const texto = (s, n) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : '');
const invitados = (L, conTu) => [...(Array.isArray(L) ? L : []).slice(0, 40).map((x, k) => (typeof x === 'string' ? { email: x, self: false, respondido: k % 2 === 0 } : { email: texto(x?.nombre, 60), self: !!x?.tu, respondido: !!x?.acepto })).filter((x) => x.email), ...(conTu && L?.length ? [{ email: 'Tú', self: true, respondido: true }] : [])];
function delArchivo(start, end) {
  const A = archivo(); if (!A || typeof A !== 'object') return null; const out = [];
  for (const [i, e] of (Array.isArray(A.eventos) ? A.eventos : []).entries()) {
    const s = iso(e?.inicio), f = iso(e?.fin); if (!s || !f || !(new Date(f) > start && new Date(s) < end)) continue;
    out.push({ id: texto(String(e.id ?? `ev-${i}`), 80), summary: texto(e.titulo, 300) || '(sin título)', start: s, end: f, isAllDay: !!e.todoElDia, origin: texto(e.origen, 24) || 'otro', htmlLink: /^https:\/\//.test(e.enlace ?? '') ? e.enlace : undefined, attendees: invitados(e.invitados, false), ...delEvento(e) });
  }
  if (A.semana && typeof A.semana === 'object') for (let f = fechaLocal(start), n = 0; medianoche(f) < end && n < 62; f = sumarDias(f, 1), n++) {
    for (const [i, x] of (Array.isArray(A.semana[String(diaSemana(f))]) ? A.semana[String(diaSemana(f))] : []).entries()) {
      const [a, b, titulo, origen, quienes = []] = Array.isArray(x) ? x : []; if (!/^\d\d:\d\d$/.test(a ?? '') || !/^\d\d:\d\d$/.test(b ?? '')) continue;
      const [y, m, d] = num(f), s = instanteLocal(y, m, d, ...a.split(':').map(Number)), t = instanteLocal(y, m, d, ...b.split(':').map(Number));
      if (t > start && s < end) out.push({ id: `semana-${f}-${i}`, summary: texto(titulo, 300) || '(sin título)', start: s.toISOString(), end: t.toISOString(), isAllDay: false, origin: texto(origen, 24) || 'otro', attendees: invitados(quienes, true) });
    }
  }
  return out;
}

// ---------- todo junto. Una lectura por rango cada minuto (el archivo puede cambiar en cualquier momento).
const CACHE_MS = 60 * 1000, guardado = new Map();
export function getEventos(start, end) {
  const key = `${start.toISOString()}|${end.toISOString()}`, c = guardado.get(key);
  if (c && Date.now() - c.at < CACHE_MS) return Promise.resolve(c.v);
  const L = delArchivo(start, end), v = { events: (L ?? []).sort((a, b) => a.start.localeCompare(b.start)), calOk: true, sinLeer: L ? [] : ['Calendario'] };
  for (const [k, x] of guardado) if (Date.now() - x.at > CACHE_MS) guardado.delete(k); guardado.set(key, { at: Date.now(), v }); return Promise.resolve(v);
}

// ---------- las notas del día: una base SQLite, tabla «notas», una fila por día
let db = null;
function base() {
  if (db) return db; if (!sqlite) throw new Error('Este Node no trae node:sqlite');
  const nueva = !fs.existsSync(RUTA.notas); if (nueva) fs.mkdirSync(path.dirname(RUTA.notas), { recursive: true });
  const d = new sqlite.DatabaseSync(RUTA.notas); d.exec('PRAGMA busy_timeout = 2000'); if (nueva) d.exec('PRAGMA journal_mode = WAL');
  d.exec("CREATE TABLE IF NOT EXISTS notas (fecha TEXT PRIMARY KEY, texto TEXT NOT NULL DEFAULT '', extrane TEXT NOT NULL DEFAULT '', nadie_pidio TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL)");
  return (db = d);
}
export const CAMPOS_NOTA = ['texto', 'extrane', 'nadie_pidio'], MAX_NOTA = 20000;
export function leeNota(fecha) { const r = base().prepare('SELECT fecha, texto, extrane, nadie_pidio, updated_at FROM notas WHERE fecha = ?').get(fecha); return r ? { ...r } : { fecha, texto: '', extrane: '', nadie_pidio: '', updated_at: '' }; }
// Solo cambia los campos que llegan; los demás quedan como están (una sola instrucción, para no pisar lo que otro proceso escriba al mismo tiempo).
export function guardaNota(fecha, campos) {
  const v = (k) => (typeof campos[k] === 'string' ? campos[k] : null), ahora = new Date().toISOString();
  base().prepare("INSERT INTO notas (fecha, texto, extrane, nadie_pidio, updated_at) VALUES (?1, COALESCE(?2, ''), COALESCE(?3, ''), COALESCE(?4, ''), ?5) ON CONFLICT(fecha) DO UPDATE SET texto = COALESCE(?2, texto), extrane = COALESCE(?3, extrane), nadie_pidio = COALESCE(?4, nadie_pidio), updated_at = ?5").run(fecha, v('texto'), v('extrane'), v('nadie_pidio'), ahora);
  return leeNota(fecha);
}
const limpiaNota = (t) => t.toWellFormed().replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '');

// ---------- Modo Grabar: una agenda INVENTADA. Acá no se lee ningún calendario ni ninguna nota.
const EJ = {
  origenes: { personal: 'Personal', empresa: 'Mi empresa', consultoria: 'Consultoría', cliente: 'Cliente' },   // nombres propios del ejemplo: ni una cuenta ni un cliente de verdad
  bloques: [
    { inicio: '09:00', fin: '09:30', titulo: 'Partida del día', foco: 'operar' }, { inicio: '09:30', fin: '13:00', titulo: 'Trabajo profundo', foco: 'desarrollar' }, { inicio: '13:00', fin: '14:30', titulo: 'Almuerzo', foco: 'operar' },
    { inicio: '14:30', fin: '16:00', titulo: 'Clientes', foco: 'operar' }, { inicio: '16:00', fin: '17:00', titulo: 'Creativo', foco: 'desarrollar' }, { inicio: '17:00', fin: '18:30', titulo: 'Ventas', foco: 'vender' },
  ],
  dias: {
    0: [['11:00', '12:30', 'Almuerzo en familia', 'personal']],
    1: [['10:00', '10:45', 'Reunión de avance', 'cliente', ['Ana', 'Tomás']], ['12:00', '12:30', 'Demo a un interesado', 'empresa', ['Camila']], ['15:00', '16:00', 'Taller con el equipo', 'consultoria', ['Ana', 'Diego', 'Sofía']], ['19:00', '20:00', 'Tenis', 'personal']],
    2: [['09:30', '10:00', 'Revisión de la semana', 'empresa', ['Camila', 'Diego']], ['11:00', '12:00', 'Entrevista', 'consultoria', ['Sofía']], ['11:30', '12:15', 'Llamada con un cliente', 'cliente', ['Tomás']], ['17:00', '17:30', 'Seguimiento de una propuesta', 'empresa', ['Ana']]],
    3: [['10:30', '11:30', 'Comité del proyecto', 'cliente', ['Ana', 'Tomás', 'Sofía']], ['14:30', '15:00', 'Demo del producto', 'empresa', ['Diego']], ['16:00', '16:45', 'Grabar un video', 'personal']],
    4: [['09:30', '10:15', 'Revisión de entregas', 'cliente', ['Tomás']], ['12:00', '13:00', 'Almuerzo con un socio', 'personal', ['Diego']], ['15:30', '16:00', 'Llamada de ventas', 'empresa', ['Camila']], ['17:30', '18:15', 'Clase en vivo', 'consultoria', ['Sofía', 'Ana']]],
    5: [['10:00', '10:30', 'Cierre de la semana', 'empresa', ['Camila', 'Diego']], ['11:00', '11:45', 'Reunión con el cliente', 'cliente', ['Ana']], ['16:30', '17:00', 'Café con un interesado', 'consultoria', ['Tomás']]],
    6: [['10:00', '11:00', 'Tenis', 'personal']],
  },
  nota: { texto: 'Esto es un ejemplo.\nLlamar a Ana por la propuesta.\nPreparar la demo del jueves.', extrane: '', nadie_pidio: '' },
};
const eventosEjemplo = (f) => (EJ.dias[diaSemana(f)] ?? []).map(([a, b, titulo, origen, quienes = []], i) => ({ id: `ejemplo-${f}-${i}`, titulo, hora: a, horaFin: b, ini: minutosDe(a), fin: minutosDe(b), origen, donde: EJ.origenes[origen], viejo: false, sinDetalle: false, enlace: null, ejemplo: true, invitados: [...quienes.map((n, k) => ({ nombre: n, tu: false, acepto: k % 2 === 0 })), ...(quienes.length ? [{ nombre: 'Tú', tu: true, acepto: true }] : [])], invitadosTotal: quienes.length ? quienes.length + 1 : 0 }));

// ---------- lo que ve la pantalla
const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1), corta = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const paraBloques = (L) => L.map((b) => ({ inicio: b.inicio, fin: b.fin, titulo: b.tituloDia, detalle: b.detalle ?? '', foco: b.foco, activo: b.activo, pasado: b.pasado, quedan: b.minutosRestantes }));
const focos = () => Object.fromEntries(Object.entries(FOCOS).map(([k, v]) => [k, String(v?.label ?? k)]));
// un evento, con sus horas de reloj en tu zona y sus minutos dentro del día pedido (lo que empezó ayer parte en 0; lo que sigue mañana llega a 1440)
function paraPantalla(e, ini, fin) {
  const a = Date.parse(e.start) <= +ini ? 0 : minutosDe(horaLocal(e.start)), b = Date.parse(e.end) >= +fin ? 1440 : minutosDe(horaLocal(e.end));
  return { id: e.id, titulo: corta(e.summary, 300), hora: horaLocal(e.start), horaFin: horaLocal(e.end), ini: a, fin: Math.max(a, b), origen: e.origin, donde: etiquetaOrigenes(e), viejo: !!e.desactualizado, sinDetalle: false, enlace: /^https:\/\//.test(e.htmlLink ?? '') ? e.htmlLink : null,
    invitados: (e.attendees ?? []).slice(0, 40).map((x) => ({ nombre: corta(String(x.email).split('@')[0].replace(/[._-]+/g, ' '), 60),   // si llega un correo, solo se muestra la parte antes de la @
      tu: !!x.self, acepto: !!x.respondido })), invitadosTotal: (e.attendees ?? []).length };
}
const conBloque = (e, bloques) => { const b = bloques.find((x) => eventoEnBloque(e.hora, x)); return { ...e, bloque: b?.titulo ?? null, foco: b?.foco ?? null }; };
async function dia(fecha, ejemplo) {
  const ahora = ahoraLocal(), esHoy = fecha === ahora.fecha, sem = diaSemana(fecha), habil = esDiaHabil(sem), hhmm = esHoy ? ahora.hhmm : '00:00';   // otro día no necesita reloj: ningún bloque queda activo ni pasado
  const comun = { fecha, hoy: ahora.fecha, esHoy, ahora: ahora.hhmm, titulo: mayus(fLarga.format(comoUTC(fecha))), anterior: sumarDias(fecha, -1), siguiente: sumarDias(fecha, 1), lunes: lunesDe(fecha), cierre: esHoy && hhmm >= '17:30', focos: focos(), leido: ahora.hhmm };
  if (ejemplo) return { ejemplo: true, ...comun, origenes: EJ.origenes, bloques: habil ? paraBloques(bloquesConEstado(sem, hhmm, EJ.bloques)) : [], eventos: eventosEjemplo(fecha), nota: { ...EJ.nota, guardada: '' }, calOk: true, sinLeer: [], sync: null };
  const ini = medianoche(fecha), fin = medianoche(sumarDias(fecha, 1)), { events, calOk, sinLeer } = await getEventos(ini, fin);
  let nota = null; try { const n = leeNota(fecha); nota = { texto: n.texto, extrane: n.extrane, nadie_pidio: n.nadie_pidio, guardada: n.updated_at && (n.texto || n.extrane || n.nadie_pidio) ? horaLocal(n.updated_at) : '' }; } catch (e) { registra('las notas', e); }
  return { ejemplo: false, ...comun, origenes: ORIGEN, bloques: habil ? paraBloques(bloquesConEstado(sem, hhmm)) : [], eventos: events.filter((e) => !e.isAllDay).map((e) => paraPantalla(e, ini, fin)), nota, calOk, sinLeer, sync: null };
}
async function semana(lunes, ejemplo) {
  const ahora = ahoraLocal(), fechas = [0, 1, 2, 3, 4].map((i) => sumarDias(lunes, i)), NOMBRE = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];
  const comun = { lunes, hoy: ahora.fecha, titulo: `Semana del ${fCorta.format(comoUTC(lunes))}`, anterior: sumarDias(lunes, -7), siguiente: sumarDias(lunes, 7), esta: lunes === lunesDe(ahora.fecha), focos: focos(), leido: ahora.hhmm };
  const arma = (porDia, bloques) => fechas.map((f, i) => ({ fecha: f, nombre: NOMBRE[i], numero: num(f)[2], esHoy: f === ahora.fecha, eventos: porDia(f).map((e) => conBloque(e, bloques)) }));
  if (ejemplo) return { ejemplo: true, ...comun, origenes: EJ.origenes, dias: arma(eventosEjemplo, EJ.bloques), calOk: true, sinLeer: [], sync: null };
  const { events, calOk, sinLeer } = await getEventos(medianoche(lunes), medianoche(sumarDias(lunes, 5)));   // lunes a viernes; el fin no se incluye
  const porDia = (f) => { const ini = medianoche(f), fin = medianoche(sumarDias(f, 1)); return events.filter((e) => !e.isAllDay && fechaLocal(e.start) === f).map((e) => paraPantalla(e, ini, fin)); };
  return { ejemplo: false, ...comun, origenes: ORIGEN, dias: arma(porDia, BLOQUES), calOk, sinLeer, sync: null };
}

// ---------- las rutas. La puerta de servidor.mjs ya pidió la clave (por internet, sin sesión, responde 401 antes de llegar acá).
//   GET  /api/agenda?fecha=YYYY-MM-DD          el día: eventos, bloques con su estado y nota
//   GET  /api/agenda/semana?lunes=YYYY-MM-DD   lunes a viernes
//   GET  /api/agenda/avisos                    las reuniones de hoy que merecen aviso (avisos.mjs)
//   POST /api/agenda/nota                      { fecha, texto?, extrane?, nadie_pidio? }
const TOPE_NOTA = 200 * 1024;
export async function agenda(req, res, u, ruta, { manda, recibe }) {
  try {
    const ejemplo = u.searchParams.get('grabar') === '1';
    if (ruta === '/api/agenda' || ruta === '/api/agenda/semana') {
      if (req.method !== 'GET') return manda(res, 405, { error: 'Solo GET' });
      const de = ruta === '/api/agenda' ? 'fecha' : 'lunes', f = u.searchParams.get(de) ?? (de === 'fecha' ? fechaLocal() : lunesDe(fechaLocal()));
      if (!esFecha(f) || (de === 'lunes' && diaSemana(f) !== 1)) return manda(res, 400, { error: 'Fecha no válida' });
      return manda(res, 200, await (de === 'fecha' ? dia(f, ejemplo) : semana(f, ejemplo)));
    }
    if (ruta === '/api/agenda/avisos') return await rutaAvisos(req, res, u, { manda, getEventos, medianoche, fechaLocal, horaLocal, sumarDias });
    if (ruta === '/api/agenda/nota') {
      if (req.method !== 'POST') return manda(res, 405, { error: 'Solo POST' });
      const d = await recibe(req, res, ['fecha', ...CAMPOS_NOTA], TOPE_NOTA); if (!d) return;
      const llegan = CAMPOS_NOTA.filter((k) => k in d);
      if (!esFecha(d.fecha) || !llegan.length || llegan.some((k) => typeof d[k] !== 'string' || d[k].length > MAX_NOTA)) return manda(res, 400, { error: 'Datos no válidos' });
      const n = guardaNota(d.fecha, Object.fromEntries(llegan.map((k) => [k, limpiaNota(d[k])])));
      return manda(res, 200, { ok: true, fecha: n.fecha, guardada: horaLocal(n.updated_at) });
    }
    return manda(res, 404, { error: 'No está' });
  } catch (e) { registra('la ruta', e); if (!res.headersSent) manda(res, 500, { error: 'No pude leer la agenda' }); }
}
