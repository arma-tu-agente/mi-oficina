// Los estados de la oficina: en qué sala está cada uno, qué hace y desde cuándo. Lo usan servidor.mjs y chat.mjs («node chat.mjs estado»), y la oficina de equipo (vivo.mjs).
// Tres capas, de la que más manda a la que menos. Todas vencen solas: nada queda pegado.
//   1. A mano: lo que la persona elige en la página. Vale 60 minutos desde que se movió (o hasta la hora que puso en Focus), o hasta que lo cambie.
//   2. Su agente: «node chat.mjs estado …». Vence a la hora que dijo (--hasta) o a los 60 minutos. La persona lo puede apagar en la página.
//   3. Automático, sin que ningún agente gaste nada:
//        la persona · reunión en el calendario → Reunión, «En reunión hasta las HH:MM» (nunca el título ni con quién; solo en la oficina de una persona, que es la que lee un calendario)
//                   · gym, entrenamiento, pádel o tenis → Gym, solo «En el gym» · piscina → Piscina, solo «En la piscina»
//                   · grabando en la oficina → Studio · sin tocar la oficina hace 30 minutos → Patio («Fuera») · si no → Lobby («Disponible»)
//        un agente  · escuchando → Lobby · dejó de escuchar hace menos de 30 minutos (está en lo que le llegó) → Focus, «Trabajando» · si no, en su escritorio, apagado
// Todo se guarda en un «lugar»: el de la oficina de una persona es LOCAL (archivos en la carpeta de datos); en una oficina de equipo cada persona tiene el suyo (vivo.mjs, lugarDe).
//   un lugar: { dueno, leeAvatar(), mueve(d) → avatar | { error }, leeEstados(), guardaEstados(E), leeSenales(), guardaSenales(S), agentes() → [{ id, nombre, escucha, ultima }] }
//   estados.json  { persona: { agente: <capa> | null, agenteMueve: true }, agentes: { <id>: <capa> } }      modo 600
//                 <capa>: { sala, texto, desde, hasta, conHora, quien? }   conHora: el agente dijo hasta cuándo (si no, son los 60 minutos y no se muestra la hora)
//   senales.json  { actividad: ISO, grabando: ISO, auto: { <id>: { clave, desde } } }                        solo el servidor. Modo 600
import fs from 'node:fs'; import path from 'node:path';
import { DIR, agentes, esCon, limpio, sello } from './mensajes.mjs'; import { DUENO } from './ajustes.mjs';
import { EN_REUNION, leeAvatar, mueve, aMano, venceMano, sinDatos, paraPantalla, ejemploAvatar } from './enlinea.mjs';
import { SALAS, ESTADOS, sala as laSala } from './public/iso-mapa.js';
export const ESTADOS_F = path.join(DIR, 'estados.json'), SENALES = path.join(DIR, 'senales.json');
// OFICINA_PRUEBA_QUIETO_MS: solo para las pruebas automáticas, acorta el rato sin tocar la oficina
export const MAX_TEXTO = 40, DURA_MS = 60 * 60000, TOPE_MS = 12 * 3600000, QUIETO_MS = Number(process.env.OFICINA_PRUEBA_QUIETO_MS) || 30 * 60000, TRABAJA_MS = 30 * 60000, GRABA_MS = 90000;

const objeto = (f) => { try { const o = JSON.parse(fs.readFileSync(f, 'utf8')); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
function escribe(f, o) { fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 }); const t = `${f}.${process.pid}.tmp`; fs.writeFileSync(t, `${JSON.stringify(o)}\n`, { mode: 0o600 }); fs.renameSync(t, f); }
const fecha = (x) => typeof x === 'string' && Number.isFinite(Date.parse(x));
const capa = (x) => (x && typeof x === 'object' && laSala(x.sala) && typeof x.texto === 'string' && fecha(x.desde) && fecha(x.hasta) ? { sala: x.sala, texto: x.texto.slice(0, 80), desde: x.desde, hasta: x.hasta, conHora: x.conHora === true, ...(esCon(x.quien) ? { quien: x.quien } : {}) } : null);
// lo que hay en un estados.json, revisado: lo que no calza se bota
export function estadosDe(o) {
  const p = o?.persona && typeof o.persona === 'object' ? o.persona : {}, A = {};
  for (const [id, x] of Object.entries(o?.agentes && typeof o.agentes === 'object' ? o.agentes : {})) { const c = capa(x); if (c && esCon(id)) A[id] = c; }
  return { persona: { agente: capa(p.agente), agenteMueve: p.agenteMueve !== false }, agentes: A };
}
export function senalesDe(o) { const A = {}; for (const [id, x] of Object.entries(o?.auto && typeof o.auto === 'object' ? o.auto : {})) if (esCon(id) && x && typeof x.clave === 'string' && fecha(x.desde)) A[id] = { clave: x.clave, desde: x.desde }; return { actividad: fecha(o?.actividad) ? o.actividad : null, grabando: fecha(o?.grabando) ? o.grabando : null, auto: A }; }
export const guardaEn = escribe, leeDe = objeto;
// el lugar de la oficina de una sola persona
export const LOCAL = { dueno: process.env.OFICINA_DUENO ? DUENO : 'Tu persona', leeAvatar, mueve, agentes, leeEstados: () => estadosDe(objeto(ESTADOS_F)), guardaEstados: (E) => escribe(ESTADOS_F, E), leeSenales: () => senalesDe(objeto(SENALES)), guardaSenales: (S) => escribe(SENALES, S) };
export const leeEstados = () => LOCAL.leeEstados(), leeSenales = () => LOCAL.leeSenales();
const viva = (c, ahora) => Boolean(c) && Date.parse(c.hasta) > ahora;

// ---------- lo que escribe un agente
export const textoOk = (t, max = MAX_TEXTO) => typeof t === 'string' && limpio(t).length <= max && !/\n/.test(limpio(t)) && sinDatos(t);
// hasta: ISO, o null para los 60 minutos de siempre
function plazo(hasta, ahora) {
  if (hasta == null) return { hasta: new Date(ahora + DURA_MS).toISOString(), conHora: false };
  const t = typeof hasta === 'string' ? Date.parse(hasta) : NaN; if (!(t > ahora && t <= ahora + TOPE_MS)) return { error: 'La hora tiene que ser más tarde que ahora y dentro de las próximas 12 horas.' };
  return { hasta: new Date(t).toISOString(), conHora: true };
}
// quien: el agente que lo pide. persona: true → el estado de su persona; si no, el suyo. Devuelve { error } o { estado, espera? }.
//   espera: la persona eligió su sala a mano y eso manda; lo del agente queda anotado y entra a esa hora (ISO) si todavía está vigente.
export function ponEstado({ quien, persona = false, sala, texto = '', hasta = null, max = MAX_TEXTO }, L = LOCAL) {
  const ahora = Date.now(), s = laSala(typeof sala === 'string' ? sala : ''); if (!s) return { error: `No hay una sala «${String(sala).slice(0, 24)}». Hay: ${SALAS.map((z) => z.id).join(', ')}.` };
  if (!L.agentes().some((a) => a.id === quien)) return { error: `No hay un agente «${String(quien).slice(0, 24)}» anotado.` };
  if (!textoOk(texto, max)) return { error: `El texto va en una línea, hasta ${max} caracteres, sin correos, teléfonos ni RUT.` };
  const p = plazo(hasta, ahora); if (p.error) return p;
  const E = L.leeEstados(), t = s.id === 'reunion' ? EN_REUNION : limpio(texto), antes = persona ? E.persona.agente : E.agentes[quien];
  if (persona && !E.persona.agenteMueve) return { error: `${L.dueno} apagó que su agente mueva su avatar. No se cambió nada.`, apagado: true };
  const c = { sala: s.id, texto: t, desde: viva(antes, ahora) && antes.sala === s.id && antes.texto === t ? antes.desde : sello(), ...p, ...(persona ? { quien } : {}) };
  if (persona) E.persona.agente = c; else E.agentes[quien] = c; L.guardaEstados(E);
  if (!persona) return { estado: c };
  const r = aplicaAgente(ahora, L); return { estado: c, ...(r.espera ? { espera: r.espera } : {}) };
}
// lo quita antes de que venza: vuelve a lo automático
export function quitaEstado({ quien, persona = false }, L = LOCAL) {
  const E = L.leeEstados(); if (persona) { if (!E.persona.agente) return { habia: false }; E.persona.agente = null; } else { if (!E.agentes[quien]) return { habia: false }; delete E.agentes[quien]; }
  L.guardaEstados(E); return { habia: true };
}

// ---------- el avatar de la persona: dónde le toca estar
// deja el avatar donde dice q, si no está ya así. En la misma sala no lo mueve de su lugar: solo cambia el cartel.
function pon(a, q, L) {
  if (a.sala === q.sala && a.motivo === q.motivo && (a.hasta ?? null) === (q.hasta ?? null) && (a.regla ?? null) === (q.regla ?? null) && a.por === 'agente') return a;
  const r = L.mueve({ ...q, por: 'agente', ...(a.sala === q.sala ? { x: a.x, y: a.y, asiento: a.asiento } : {}) }); return r.error ? a : r;
}
// la capa 2: lo que dijo su agente, si la persona no eligió a mano. No mira el calendario: lo puede llamar chat.mjs.
export function aplicaAgente(ahora = Date.now(), L = LOCAL) {
  const a = L.leeAvatar(); if (aMano(a, ahora)) return { espera: new Date(venceMano(a)).toISOString() };
  const { agente: g, agenteMueve } = L.leeEstados().persona; if (!agenteMueve || !viva(g, ahora)) return {};
  return { avatar: pon(a, { sala: g.sala, motivo: g.texto, hasta: g.conHora ? g.hasta : null, regla: null }, L) };
}
// lo automático, puro: qué le toca según el calendario, la grabación y la última vez que tocó la oficina. null: dejarlo como está.
export function automatico({ avatar, reunion, senales, ahora }) {
  if (reunion?.hasta && Date.parse(reunion.hasta) > ahora) return reunion.sala ? { sala: reunion.sala, motivo: '', hasta: reunion.hasta, regla: 'actividad' } : { sala: 'reunion', motivo: EN_REUNION, hasta: reunion.hasta, regla: 'reunion' };
  if (reunion == null && ['reunion', 'actividad'].includes(avatar.regla) && avatar.hasta && Date.parse(avatar.hasta) > ahora) return null;   // no se pudo leer el calendario: sigue hasta la hora que tenía, y ahí vence
  if (senales.grabando && ahora - Date.parse(senales.grabando) < GRABA_MS) return { sala: 'studio', motivo: '', hasta: null, regla: 'grabando' };
  if (!senales.actividad || ahora - Date.parse(senales.actividad) >= QUIETO_MS) return { sala: 'patio', motivo: '', hasta: null, regla: 'quieto' };
  return { sala: 'lobby', motivo: '', hasta: null, regla: 'libre' };
}
// las tres capas, en orden. reunion: () => Promise<{ hasta } | false | null>. Solo el servidor (lee el calendario).
export async function ponAlDia(reunion, ahora = Date.now(), L = LOCAL) {
  const a = L.leeAvatar(); if (aMano(a, ahora)) return a;
  const r = aplicaAgente(ahora, L); if (r.avatar) return r.avatar;
  let hay = null; try { hay = await reunion(); } catch {}
  const q = automatico({ avatar: a, reunion: hay, senales: L.leeSenales(), ahora }); return q ? pon(a, q, L) : a;
}
// lo mismo donde no hay un calendario que leer (la oficina de equipo): no espera nada
export function ponAlDiaSinCalendario(L, ahora = Date.now()) {
  const a = L.leeAvatar(); if (aMano(a, ahora)) return a;
  const r = aplicaAgente(ahora, L); if (r.avatar) return r.avatar;
  const q = automatico({ avatar: a, reunion: false, senales: L.leeSenales(), ahora }); return q ? pon(a, q, L) : a;
}
// la persona se movió a mano: eso manda, y lo que su agente había dicho se borra (no vuelve solo a los 60 minutos)
export function trasMano(L = LOCAL) { const E = L.leeEstados(); if (E.persona.agente) { E.persona.agente = null; L.guardaEstados(E); } senal({ pulso: true }, L); }
// «Soltar»: lo que eligió a mano deja de mandar ahora, sin esperar los 60 minutos
export function suelta(L = LOCAL) { const a = L.leeAvatar(); if (aMano(a)) L.mueve({ sala: a.sala, x: a.x, y: a.y, asiento: a.asiento, motivo: '', por: 'agente', regla: 'suelta' }); }
export function ajusta({ agenteMueve }, L = LOCAL) { const E = L.leeEstados(); E.persona.agenteMueve = agenteMueve === true; if (!E.persona.agenteMueve) E.persona.agente = null; L.guardaEstados(E); return E.persona; }
// las señales de la página: tocó la oficina (pulso) o está grabando (se repite cada 30 segundos mientras graba)
export function senal({ pulso = false, grabando = null }, L = LOCAL) { const S = L.leeSenales(), ya = sello(); if (pulso || grabando) S.actividad = ya; if (grabando === true) S.grabando = ya; if (grabando === false) S.grabando = null; L.guardaSenales(S); }

// ---------- los agentes: dónde está cada uno. anota: true (solo el servidor) lleva la cuenta de desde cuándo están así los que salen solos.
export function deAgentes({ ahora = Date.now(), anota = false } = {}, L = LOCAL) {
  const E = L.leeEstados(), S = L.leeSenales(); let cambio = false; const vistos = new Set();
  const R = L.agentes().map((a) => {
    const x = E.agentes[a.id]; let e = null;
    if (viva(x, ahora)) e = { sala: x.sala, texto: x.texto, desde: x.desde, hasta: x.conHora ? x.hasta : null, por: 'agente' };
    else if (a.escucha) { vistos.add(a.id); if (S.auto[a.id]?.clave !== 'escucha') { S.auto[a.id] = { clave: 'escucha', desde: sello(new Date(ahora)) }; cambio = true; } e = { sala: 'lobby', texto: '', rotulo: 'Escuchando', desde: S.auto[a.id].desde, hasta: null, por: 'auto' }; }
    else if (a.ultima && ahora - Date.parse(a.ultima) < TRABAJA_MS) e = { sala: 'focus', texto: 'Trabajando', desde: a.ultima, hasta: null, por: 'auto' };
    if (e) { const s = laSala(e.sala); e = { ...e, nombre: s.nombre, rotulo: e.rotulo ?? ESTADOS[s.estado].texto }; }   // rotulo: lo que se lee cuando no escribió un texto
    return { ...a, estado: e };
  });
  for (const id of Object.keys(S.auto)) if (!vistos.has(id)) { delete S.auto[id]; cambio = true; }
  if (anota && cambio) L.guardaSenales(S);
  return R;
}
// lo que solo ve la persona de su propio estado: si su agente la puede mover, quién la dejó así y hasta cuándo manda lo que eligió a mano
export function loMio(a, L = LOCAL) { const { agente: g, agenteMueve } = L.leeEstados().persona, p = paraPantalla(a), q = p.fuente === 'agente' && g?.quien ? L.agentes().find((z) => z.id === g.quien) : null; return { agenteMueve, fuente: p.fuente, vence: p.vence, ...(q ? { quien: q.nombre } : {}) }; }
// el estado del dueño, para la página de la oficina de una persona: el avatar y, además, lo suyo
export function dePersona(a = leeAvatar()) { return { ...paraPantalla(a), ...loMio(a) }; }

// ---------- las rutas de la oficina de una persona. La puerta de servidor.mjs ya pidió la clave; recibe() revisa tipo, origen, tamaño y campos.
//   GET  /api/avatar[?grabar=1]       dónde está, su cartel, desde cuándo, quién lo dejó así y hasta cuándo manda
//   POST /api/avatar {sala, x?, y?, asiento?, hasta?, motivo?}   lo mueve el dueño desde la página (a mano)
//   POST /api/estados { pulso: true } | { grabando: true | false } | { agenteMueve: true | false } | { suelta: true }
let reloj = null, reunionFn = null, cache = { t: 0, v: null };
const reunion = async () => { if (Date.now() - cache.t > 20000) cache = { t: Date.now(), v: await reunionFn().catch(() => null) }; return cache.v; };   // el calendario, a lo más cada 20 segundos
// una sola señal por pedido: { clave: valor }. Devuelve la clave, o null si no calza. (La usa también la oficina de equipo, con menos claves.)
export function unaSenal(d, claves) { const K = Object.keys(d); return K.length === 1 && claves.includes(K[0]) && typeof d[K[0]] === 'boolean' && (K[0] === 'grabando' || K[0] === 'agenteMueve' || d[K[0]] === true) ? K[0] : null; }
export async function rutaEstados(req, res, u, ruta, { manda, recibe, reunionAhora }) {
  reunionFn ??= reunionAhora; if (!reloj) { reloj = setInterval(() => { ponAlDia(reunion).catch(() => {}); deAgentes({ anota: true }); }, 60000); reloj.unref?.(); }
  if (ruta === '/api/estados') {
    if (req.method !== 'POST') return manda(res, 405, { error: 'Solo POST' });
    const d = await recibe(req, res, ['pulso', 'grabando', 'agenteMueve', 'suelta'], 256); if (!d) return;
    const k = unaSenal(d, ['pulso', 'grabando', 'agenteMueve', 'suelta']); if (!k) return manda(res, 400, { error: 'Datos no válidos' });
    if (k === 'pulso') senal({ pulso: true }); else if (k === 'grabando') senal({ grabando: d.grabando }); else if (k === 'agenteMueve') ajusta(d); else suelta();
    return manda(res, 200, dePersona(await ponAlDia(reunion)));
  }
  if (req.method === 'GET') return manda(res, 200, u.searchParams.get('grabar') === '1' ? { ...ejemploAvatar(), agenteMueve: true } : dePersona(await ponAlDia(reunion)));
  if (req.method !== 'POST') return manda(res, 405, { error: 'Solo GET o POST' });
  const d = await recibe(req, res, ['sala', 'x', 'y', 'asiento', 'hasta', 'motivo'], 1024); if (!d) return;
  if (typeof d.sala !== 'string' || ['motivo', 'asiento', 'hasta'].some((k) => d[k] != null && typeof d[k] !== 'string') || ((d.x == null) !== (d.y == null))) return manda(res, 400, { error: 'Datos no válidos' });
  const a = mueve({ sala: d.sala, x: d.x, y: d.y, asiento: d.asiento ?? null, hasta: d.hasta ?? null, motivo: d.motivo ?? '', por: 'dueno' }); if (a.error) return manda(res, 400, { error: a.error });
  trasMano(); return manda(res, 200, dePersona(a));
}
