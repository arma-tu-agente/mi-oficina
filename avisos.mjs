// Aviso de reuniones · qué eventos de la agenda merecen el «¡Reunión en 2 minutos!» y con qué enlace de videollamada. Lo pinta public/avisos.js.
// No lee calendarios: usa los eventos que ya trajo agenda.mjs del archivo que deja tu agente (mismos pedidos, misma caché). Solo lectura.
// Es de la oficina de una persona. En la de equipo está apagado: la agenda es de una sola persona y la oficina de equipo no la lee (EQUIPO.md).
import crypto from 'node:crypto';

// ---------- el enlace de la videollamada: solo https, solo Meet, Zoom, Teams y Webex, y solo si apunta a una reunión (en las descripciones vienen también enlaces de ayuda y de opciones)
const SALAS = [
  [/^meet\.google\.com$/, /^\/(lookup\/[\w-]+|[a-z]{3,4}-[a-z]{3,5}-[a-z]{3,4})\/?$/i],
  [/^([a-z0-9-]+\.)*zoom\.(us|com)$/, /^\/(j|my|w|s|wc)\/./],
  [/^teams\.(microsoft\.com|live\.com|cloud\.microsoft)$/, /^\/(l\/meetup-join|meet)\/./],
  [/^([a-z0-9-]+\.)*webex\.com$/, /^\/(meet|join|wbxmjs|webappng|[\w.-]+\/j\.php)\b/],
];
function sala(x) {
  let u; try { u = new URL(String(x)); } catch { return null; }
  if (/\.safelinks\.protection\.outlook\.com$/.test(u.hostname)) try { u = new URL(u.searchParams.get('url')); } catch { return null; }   // hay correos que envuelven los enlaces: vale el de adentro
  if (u.protocol !== 'https:' || u.username || u.password || u.port || u.href.length > 2000) return null;
  return SALAS.some(([host, ruta]) => host.test(u.hostname) && ruta.test(u.pathname)) ? u.href : null;
}
const enTexto = (t) => String(t ?? '').slice(0, 60000).replace(/&amp;/g, '&').match(/https:\/\/[^\s"'<>()[\]]+/g) ?? [];
const primera = (L) => { for (const x of L) { const s = x && sala(x); if (s) return s; } return null; };

// ---------- lo que agenda.mjs le agrega a cada evento al leerlo del archivo: { video, cancelada, rechazada }
// e: el evento como viene en eventos.json. «video» (o «enlace», «lugar», «descripcion») puede traer la sala; «cancelada» y «rechazada» son opcionales.
const CANCELADA = /^[\s[(]*(cancell?ed|cancelad[oa]|declined|rechazad[oa])\b/i;   // muchos calendarios lo escriben en el título: con esto no hay aviso
const TITULO_CANCELADA = /^[\s[(]*(cancell?ed|cancelad[oa])\s*[:\])]/i;   // «Cancelado: Comité», «[Cancelada] Comité»: con esto, además, sale del calendario
/** Cancelada por su estado o por su título (no todos los calendarios dejan el estado). No se muestra ni cuenta. */
export const esCancelada = (e) => !!e.cancelada || TITULO_CANCELADA.test(e.summary ?? '');
/** Lo que se lee en pantalla: sin título es «Ocupado». El resumen de adentro no cambia, para no callar su aviso (BLOQUE) ni juntar dos distintos. */
export const tituloVisible = (e) => (/^\s*(\(sin título\)|\(no title\))?\s*$/i.test(e.summary ?? '') ? 'Ocupado' : e.summary);
export const delEvento = (e) => ({ video: primera([e?.video, e?.enlace, ...enTexto(e?.lugar), ...enTexto(e?.descripcion)]), cancelada: e?.cancelada === true || TITULO_CANCELADA.test(e?.titulo ?? ''), rechazada: e?.rechazada === true });

// ---------- ¿es una reunión de verdad?
// Avisa si hay invitados o videollamada. Lo que anotaste solo para ti («Corte de pelo», «Block») no trae ninguno de los dos.
const BLOQUE = /^\s*(deep work( \+ reuniones)?|trabajo profundo|focus( time)?|foco|almuerzo|lunch( break)?|colaci[oó]n|block|bloque|busy|ocupado|home|no disponible|out of office|ooo)\s*$/i;
const MEDIO_DIA = 12 * 36e5;
export function esReunion(e) {
  if (e.isAllDay || e.cancelada || e.rechazada || CANCELADA.test(e.summary) || BLOQUE.test(e.summary)) return false;
  if (Date.parse(e.end) - Date.parse(e.start) >= MEDIO_DIA) return false;
  return (e.attendees?.length ?? 0) > 0 || !!e.video;
}
const limpia = (t) => String(t).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) || 'Reunión';
const OPACO = /^(bloqueado|\(sin título\)|reunión|meeting)$/i;   // con estos títulos no se sabe si dos son la misma
const claveDe = (t) => crypto.createHash('sha256').update(t).digest('hex').slice(0, 14);
/** Las reuniones para avisar, una vez cada una aunque estén en dos calendarios (mismo inicio y mismo título o misma sala). */
export function paraAvisar(eventos) {
  const L = [];
  for (const e of eventos.filter(esReunion)) {
    const ini = Date.parse(e.start), titulo = limpia(e.summary), t = titulo.toLowerCase(), opaco = OPACO.test(titulo), origenes = e.origenes ?? [e.origin];
    const ya = L.find((x) => x.ini === ini && ((x.video && x.video === (e.video ?? null)) || (!opaco && x.t === t)));
    if (ya) { ya.video ??= e.video ?? null; ya.origenes = [...new Set([...ya.origenes, ...origenes])]; continue; }
    L.push({ clave: claveDe(`${ini}|${opaco ? e.id : t}`), ini, fin: Date.parse(e.end), titulo: limpia(tituloVisible(e)), t, video: e.video ?? null, origenes });
  }
  return L.sort((a, b) => a.ini - b.ini).map(({ t, ...x }) => x);
}

// GET /api/agenda/avisos → { reuniones: [{ clave, ini, fin, hora, titulo, video, origenes }], sinLeer }. Hoy, y desde las 22:00 también mañana.
// En modo Grabar avisa igual, pero sin título ni enlace: solo «Reunión» y la hora.
export async function rutaAvisos(req, res, u, { manda, getEventos, medianoche, fechaLocal, horaLocal, sumarDias }) {
  if (req.method !== 'GET') return manda(res, 405, { error: 'Solo GET' });
  const ahora = Date.now(), hoy = fechaLocal(ahora), dias = [hoy], man = sumarDias(hoy, 1); if (+medianoche(man) - ahora < 2 * 36e5) dias.push(man);
  const partes = []; for (const d of dias) partes.push(await getEventos(medianoche(d), medianoche(sumarDias(d, 1))));   // el mismo rango que pide Hoy: comparte su caché
  const L = paraAvisar(partes.flatMap((p) => p.events)).filter((r) => r.ini > ahora - 10 * 60000), tapa = u.searchParams.get('grabar') === '1';
  return manda(res, 200, { reuniones: L.map((r) => ({ ...r, hora: horaLocal(r.ini), ...(tapa ? { titulo: 'Reunión', video: null } : {}) })), sinLeer: [...new Set(partes.flatMap((p) => p.sinLeer))] });
}
