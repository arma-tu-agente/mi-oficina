// La oficina de equipo en vivo: quién está, dónde está su avatar, el chat común y los avisos que el servidor empuja (SSE). Sin librerías.
//   GET /api/vivo   un flujo por pestaña abierta. Llega «hola» (todo lo que se ve), después «persona», «fuera», «sala», «metas», «oficina», «empresa» y «equipo».
//                   «mio» (hay algo nuevo en tu chat o en tu panel) va solo a las conexiones de esa persona: el filtro está acá, no en la página.
// El avatar de cada persona se guarda en su carpeta (personas/<id>/avatar.json). Un asiento lo ocupa una sola persona a la vez: lo valida mueveA.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { calcula, leeSala, agregaSala, yaArchivado, sinDatos, vigente, MAX_SALA, SALA } from './enlinea.mjs'; import { esId, limpio, sello } from './mensajes.mjs';
import { personas, activa, publica, carpetaDe, agentesDe, sesionVive } from './equipo.mjs';
import { LLEGADA, SITIOS, sala as laSala } from './public/iso-mapa.js';

// ---------- el tope de frecuencia: n cosas cada ms, por quien sea (persona o agente)
const cubos = new Map();
export function pasa(clave, n, ms) { const a = Date.now(), v = (cubos.get(clave) ?? []).filter((t) => a - t < ms); if (v.length >= n) { cubos.set(clave, v); return false; } v.push(a); cubos.set(clave, v); return true; }
setInterval(() => { const a = Date.now(); for (const [k, v] of cubos) if (!v.some((t) => a - t < 6e4)) cubos.delete(k); }, 6e4).unref();

// ---------- presencia: una persona está en línea si tiene la página abierta; un agente, si escuchó hace menos de 2 minutos
const flujos = new Set(), agentesVistos = new Map(), ESCUCHA = 120000, GRACIA = 8000, salio = new Map();
export const enLinea = (pid) => [...flujos].some((f) => f.persona === pid) || Date.now() - (salio.get(pid) ?? 0) < GRACIA;
export function late(pid, aid) { const k = `${pid}:${aid}`, antes = escucha(pid, aid); agentesVistos.set(k, Date.now()); if (!antes) avisaPersona(pid); }
export const escucha = (pid, aid) => Date.now() - (agentesVistos.get(`${pid}:${aid}`) ?? 0) < ESCUCHA;
export const ultima = (pid, aid) => { const t = agentesVistos.get(`${pid}:${aid}`); return t ? sello(new Date(t)) : null; };
// un agente que dejó de escuchar se apaga solo en el mapa
setInterval(() => { for (const [k, t] of agentesVistos) { const viejo = Date.now() - t; if (viejo >= ESCUCHA && viejo < ESCUCHA + 15000) avisaPersona(k.split(':')[0]); } }, 15000).unref();

// ---------- el avatar de cada persona
const archivoDe = (pid) => path.join(carpetaDe(pid), 'avatar.json'), avatares = new Map();
function inicio(pid) { const i = Math.max(0, personas().findIndex((p) => p.id === pid)), [x, y] = i ? SITIOS[(i - 1) % SITIOS.length] : LLEGADA.lobby; return { sala: 'lobby', x, y, asiento: null, hasta: null, motivo: '', por: 'dueno', cuando: null }; }
export function avatarDe(pid) {
  if (avatares.has(pid)) return avatares.get(pid);
  let a = null; try { const j = JSON.parse(fs.readFileSync(archivoDe(pid), 'utf8')); if (laSala(j.sala) && Number.isFinite(j.x) && Number.isFinite(j.y)) a = { ...inicio(pid), ...j }; } catch {}
  a ??= inicio(pid); avatares.set(pid, a); return a;
}
function guardaAvatar(pid, a) { const f = archivoDe(pid); fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 }); const t = `${f}.${process.pid}.tmp`; fs.writeFileSync(t, `${JSON.stringify(a)}\n`, { mode: 0o600 }); fs.renameSync(t, f); avatares.set(pid, a); }
const sentadoEn = (asiento, menos) => personas().find((p) => p.id !== menos && p.estado === 'activa' && enLinea(p.id) && avatarDe(p.id).asiento === asiento) ?? null;
// mueve el avatar de pid. por: 'dueno' (la persona, desde la página) o 'agente' (su agente). Devuelve { error, ocupado? } o el avatar nuevo.
export function mueveA(pid, d, por) {
  const a = calcula({ ...d, por }); if (a.error) return a;
  if (a.asiento) { const q = sentadoEn(a.asiento, pid); if (q) return { error: `Ese asiento está ocupado: ahí está ${q.nombre}.`, ocupado: true }; }
  guardaAvatar(pid, a); avisaPersona(pid); return a;
}
// al volver: si alguien tomó su asiento mientras no estaba, queda de pie en esa sala
function alVolver(pid) { const a = avatarDe(pid); if (a.asiento && sentadoEn(a.asiento, pid)) { const [x, y] = LLEGADA[a.sala]; guardaAvatar(pid, { ...a, x, y, asiento: null, cuando: sello() }); } }

// ---------- lo que todos ven de cada persona
export function ficha(p) {
  const a = avatarDe(p.id);
  return { ...publica(p), enLinea: enLinea(p.id), avatar: { sala: a.sala, x: a.x, y: a.y, asiento: a.asiento ?? null, hasta: vigente(a.hasta) ? a.hasta : null, motivo: a.motivo ?? '', por: a.por === 'agente' ? 'agente' : 'dueno', cuando: a.cuando },
    agentes: agentesDe(p.id).filter((x) => x.conectado).map((x) => ({ id: x.id, nombre: x.nombre, de: x.de ?? '', escucha: escucha(p.id, x.id) })) };
}
export const todos = () => personas().filter((p) => p.estado === 'activa').map(ficha);

// ---------- los flujos (SSE)
// pendiente: lo que una conexión puede tener sin recibir. Si del otro lado nadie lee, se corta (la página, si existe, se reconecta sola) en vez de juntar memoria acá.
export const TOPES = { porPersona: 6, total: 300, pendiente: 256 * 1024 };
function escribe(f, tipo, datos) { try { f.res.write(`event: ${tipo}\ndata: ${JSON.stringify(datos)}\n\n`); } catch {} if (f.res.writableLength > TOPES.pendiente) suelta(f, null, true); }
export function emite(tipo, datos, { solo = null } = {}) { for (const f of flujos) if (!solo || f.persona === solo) escribe(f, tipo, datos); }
export function avisaPersona(pid) { const p = activa(pid); if (p) emite('persona', ficha(p)); else emite('fuera', { id: pid }); }
function suelta(f, aviso = null, yaMismo = false) { if (!flujos.delete(f)) return; if (aviso) escribe(f, aviso, {}); try { if (yaMismo) f.res.destroy(); else f.res.end(); } catch {} salio.set(f.persona, Date.now()); setTimeout(() => { if (!enLinea(f.persona)) avisaPersona(f.persona); }, GRACIA + 200).unref(); }
export function abre(req, res, { persona, h }, cabeceras, hola) {
  const suyos = [...flujos].filter((f) => f.persona === persona.id); if (suyos.length >= TOPES.porPersona) suelta(suyos[0]);
  if (flujos.size >= TOPES.total) { res.writeHead(503, cabeceras); return res.end(); }
  res.writeHead(200, { ...cabeceras, 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
  const estaba = enLinea(persona.id), f = { res, persona: persona.id, h }; res.write('retry: 3000\n\n'); flujos.add(f); salio.delete(persona.id);
  if (!estaba) alVolver(persona.id);
  escribe(f, 'hola', hola()); if (!estaba) avisaPersona(persona.id);
  res.on('close', () => suelta(f));
}
// corta al tiro las conexiones de alguien (al quitarlo o al cerrar su sesión)
export function corta(pid, h = null) { for (const f of [...flujos]) if (f.persona === pid && (!h || f.h === h)) suelta(f, 'adios'); }
// cada 2 segundos: quien ya no tiene sesión o ya no está en la oficina, se va (también si lo quitaron con el comando); y un latido para que el túnel no cierre el flujo
let latido = 0;
setInterval(() => { for (const f of [...flujos]) { if (!sesionVive(f.h)) { suelta(f, 'adios'); continue; } if (f.res.writableLength > TOPES.pendiente) { suelta(f, null, true); continue; } if (latido % 10 === 0) { try { f.res.write(': sigue\n\n'); } catch {} } } latido++; }, 2000).unref();

// ---------- el chat común (sala.jsonl). Parte vacío: lo que había antes de ser equipo era de una sola persona y «iniciar» lo deja en su archivo privado.
// Cada mensaje sale con quién lo escribió por separado (autor, y si es un agente, de quién es): así nadie tiene que adivinarlo leyendo el texto.
let cacheSala = { k: null, v: null };
export function sala() { let s; try { s = fs.statSync(SALA); } catch { return { total: 0, base: 0, mensajes: [] }; } const k = `${s.ino}:${s.size}:${s.mtimeMs}`; if (cacheSala.k !== k) cacheSala = { k, v: leeSala() }; return cacheSala.v; }
const nombreDe = (pid) => personas().find((p) => p.id === pid)?.nombre ?? 'Alguien';
function paraFuera(m) {
  if (m.de === 'dueno') { const l = personas().find((p) => p.rol === 'lider'); return { id: m.id, cuando: m.cuando, de: 'persona', persona: l?.id ?? null, quien: null, firma: l?.nombre ?? m.firma, autor: l?.nombre ?? m.firma, agente_de: null, texto: m.texto }; }
  if (!m.persona) return { id: m.id, cuando: m.cuando, de: 'agente', persona: null, quien: m.quien, firma: m.firma || 'Un agente', autor: m.firma || 'Un agente', agente_de: null, texto: m.texto };   // un agente de antes de ser equipo
  const deQuien = nombreDe(m.persona); return { id: m.id, cuando: m.cuando, de: m.de, persona: m.persona, quien: m.quien ?? null, firma: m.firma, autor: m.de === 'agente' ? m.agente ?? m.firma.split(' · de ')[0] : deQuien, agente_de: m.de === 'agente' ? deQuien : null, texto: m.texto };
}
// quién escribe sale de la identidad (sesión o credencial), nunca del pedido
export function escribeEnSala({ persona, agente = null }, { id = crypto.randomUUID(), texto }) {
  const t = typeof texto === 'string' ? limpio(texto) : ''; if (!t) return { error: 'No llegó texto.' }; if (t.length > MAX_SALA) return { error: `Muy largo: el tope es ${MAX_SALA} caracteres.` };
  if (!sinDatos(t)) return { error: 'Trae un correo, un teléfono o un RUT, y esos no van en el chat común.' }; if (!esId(id)) return { error: 'Datos no válidos.' };
  const ya = sala().mensajes.find((m) => m.id === id); if (ya) return ya.texto === t && ya.persona === persona.id && (ya.quien ?? null) === (agente?.id ?? null) ? { mensaje: paraFuera(ya), repetido: true } : { error: 'Ese mensaje ya existe con otro texto.', choque: true };
  if (yaArchivado(id)) return { repetido: true, archivado: true, mensaje: null };   // ya se guardó y salió de la vista: reenviarlo no lo duplica
  const m = { id, cuando: sello(), de: agente ? 'agente' : 'persona', persona: persona.id, ...(agente ? { quien: agente.id, agente: agente.nombre } : {}), firma: agente ? `${agente.nombre} · de ${persona.nombre}` : persona.nombre, texto: t };
  agregaSala(m); const f = paraFuera(m); emite('sala', { mensaje: f }); return { mensaje: f };
}
// Los mensajes después de la línea «desde», de a 200. menos: no traer los de este autor ({ persona, agente }).
// Por defecto van los 200 más nuevos (para la página). viejos: van los 200 que siguen a «desde», y «hasta» queda en el último entregado: quien lee en orden (un agente) pide de nuevo y no se salta ninguno.
// Nunca se recorta en silencio: faltan = cuántos hay después de «desde» que no vienen en esta respuesta; archivados = cuántos ya salieron de la vista (rotaron a sala-archivo/); como = cómo pedirlos.
export const PAGINA_SALA = 200;
export function deLaSala(desde = 0, menos = null, { viejos = false } = {}) {
  const v = sala(), d = desde > v.total ? 0 : desde, T = v.mensajes.filter((m) => m.n > d && !(menos && m.persona === menos.persona && (m.quien ?? null) === (menos.agente ?? null)));
  const M = viejos ? T.slice(0, PAGINA_SALA) : T.slice(-PAGINA_SALA), faltan = T.length - M.length, archivados = Math.max(0, (v.base ?? 0) - d), hasta = viejos && faltan ? M.at(-1).n : v.total;
  const como = [faltan ? (viejos ? `Quedan ${faltan} más: pide de nuevo con desde=${hasta}.` : `Hay ${faltan} anteriores sin entregar: pídelos en orden con desde=${d}&viejos=1, y sigue con el «hasta» de cada respuesta.`) : '', archivados ? `${archivados} más antiguos ya no están a la vista: quedaron en sala-archivo/, en la carpeta de datos de la oficina. Pídeselos a quien administra ese computador.` : ''].filter(Boolean).join(' ');
  return { hasta, reinicia: desde > v.total, mensajes: M.map(paraFuera), faltan, archivados, ...(como ? { como } : {}) };
}
export const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
export { nombreDe };
