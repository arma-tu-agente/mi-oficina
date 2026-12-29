// La oficina de equipo: quién es quién. Personas, invitaciones, sesiones, credenciales de los agentes y el registro. Diseño y permisos: EQUIPO.md.
// Todo vive en <OFICINA_DATOS>/equipo (carpeta 700, archivos 600). De claves, invitaciones, sesiones y credenciales solo se guarda la huella.
//   personas.json      { version, oficina: { nombre, salas, empresa: { por, nombre, cuando } }, personas: [{ id, nombre, rol, estado, clave: { sal, h } | null, recupera, personaje, creada, restablecida?, claveCambiada?, aviso? }] }
//   conocidos.json     [{ persona, tipo: 'ap' | 'ip', h, cuando }]: los aparatos y las redes desde donde cada persona ya entró bien (solo huellas). No dan acceso: le guardan el turno al entrar.
//                      recupera: la huella del código de recuperación de esa persona (se le muestra una vez, al crear su clave)
//   invitaciones.json  [{ h, persona, vence, creada }]            un solo uso
//   sesiones.json      [{ h, persona, vence, creada }]
//   agentes.json       [{ persona, id, nombre, de, h, creada }]   h: la huella de su credencial (null: todavía no se conecta)
//   segundo.json       { <persona>: { secreto, ultimo, desde } }: el segundo paso de quien lo activó. El secreto va tal cual (hace falta para comprobar): quien lea este archivo lo tiene
//   voz-gasto.json     los segundos de voz de hoy por persona (gasto-voz.mjs)
//   empresa.md         lo común de la empresa, que cada agente lee al conectarse
//   registro.jsonl     quién hizo qué (sin claves, credenciales ni textos)   ·   intentos.jsonl   las entradas y códigos que no sirvieron. Cada uno guarda sus últimos 5 a 10 MB
//   personas/<id>/archivo/   lo que esa persona tenía antes de un restablecimiento sin su clave ni su código (o, para quien lidera, la sala y las metas de antes de ser equipo). Ninguna ruta lo sirve.
// Mientras no existan las carpetas equipo/ ni personas/, la oficina es de una sola persona y nada de esto se usa. Si existen y las cuentas no se pueden leer, la oficina se cierra (modo «roto»).
// Comandos del líder, en el computador de la oficina:   node equipo.mjs   (sin argumentos muestra el uso)
import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { CLIENTE, DATOS, NUBE, PUBLICO, PUERTO } from './ajustes.mjs'; import { sueltaRoot } from './privilegios.mjs'; import { revisa, limpia, DE_PARTIDA } from './public/personaje.js'; import { SALAS, ESTADOS } from './public/iso-mapa.js'; import { sinInvisibles } from './mensajes.mjs'; import { COSTO, scrypt } from './candado.mjs'; import { calza, enlaceApp, revisaClave, secretoNuevo } from './claves.mjs';

export const DIR = path.join(DATOS, 'equipo'), PERSONAS = path.join(DATOS, 'personas');
const F = (n) => path.join(DIR, n), DIA = 864e5, HORA = 36e5;
export const ROLES = ['lider', 'equipo'], TOPE = { personas: 40, agentes: 6, nombre: 40, oficina: 40, sala: 16, estado: 24, empresa: 32768 };
export const esUsuario = (x) => typeof x === 'string' && /^[a-z][a-z0-9-]{1,23}$/.test(x);
const RESERVADOS = new Set(['dueno', 'agente', 'local', 'todos', 'sin', 'equipo', 'oficina', 'admin', 'lider']);
const sello = () => new Date().toISOString();
const limpio = (t) => sinInvisibles(String(t ?? '').toWellFormed().replace(/[\u0000-\u001f\u007f]/g, ' ')).replace(/\s+/g, ' ').trim();
const huella = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const igual = (a, b) => { const x = Buffer.from(String(a), 'hex'), y = Buffer.from(String(b), 'hex'); return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y); };

// ---------- los archivos: se leen con caché por fecha de cambio (así un comando del líder se nota al tiro) y se escriben enteros (temporal + rename)
const cache = new Map();
function lee(n, si = null) {
  let s; try { s = fs.statSync(F(n)); } catch { cache.delete(n); return si; }
  const k = `${s.ino}:${s.size}:${s.mtimeMs}`, c = cache.get(n); if (c?.k === k) return c.v;
  let v = si; try { v = JSON.parse(fs.readFileSync(F(n), 'utf8')); } catch {} cache.set(n, { k, v }); return v;
}
function guarda(n, d) {
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); fs.chmodSync(DIR, 0o700);
  const t = `${F(n)}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`; fs.writeFileSync(t, `${JSON.stringify(d, null, 1)}\n`, { mode: 0o600 }); fs.renameSync(t, F(n)); cache.delete(n);
}
// el registro: quién y qué. Nunca una clave, una credencial, un código ni un texto de chat.
const TOPE_REGISTRO = Number(process.env.OFICINA_PRUEBA_TOPE_REGISTRO) || 5 * 1048576;
export function registra(que, d = {}) {
  const f = /no-vale$/.test(que) ? 'intentos' : 'registro';   // los intentos fallidos los puede escribir cualquiera desde afuera: van aparte, para que no empujen lo demás
  try { fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); if (fs.statSync(F(`${f}.jsonl`), { throwIfNoEntry: false })?.size > TOPE_REGISTRO) fs.renameSync(F(`${f}.jsonl`), F(`${f}-anterior.jsonl`)); const fd = fs.openSync(F(`${f}.jsonl`), 'a', 0o600); try { fs.writeSync(fd, `${JSON.stringify({ cuando: sello(), que, ...d })}\n`); } finally { fs.closeSync(fd); } } catch {}
}

// ---------- ¿es de equipo?
//   'una': nunca fue de equipo · 'equipo' · 'roto': hay carpeta de equipo o de personas, pero las cuentas no están o no se pueden leer.
//   Roto no vuelve a ser «una persona» (eso dejaría el chat común y las pantallas abiertas en este computador, sin clave): la oficina se cierra hasta que se restaure personas.json.
let visto = { t: 0, v: 'una' };
export function modo() {
  const a = Date.now(); if (a - visto.t <= 800) return visto.v; let v = 'una';
  if (fs.existsSync(DIR) || fs.existsSync(PERSONAS)) { const b = lee('personas.json'); v = b && typeof b === 'object' && Array.isArray(b.personas) && b.personas.length ? 'equipo' : 'roto'; }
  visto = { t: a, v }; return v;
}
export const esEquipo = () => modo() !== 'una';
export const ROTO = 'La oficina de equipo no puede leer sus cuentas (equipo/personas.json). Queda cerrada hasta que quien administra el computador restaure ese archivo desde su respaldo.';
const base = () => lee('personas.json');
const cambia = (f) => { const b = structuredClone(base()); const r = f(b); if (r?.error) return r; guarda('personas.json', b); return r ?? {}; };
export const carpetaDe = (id) => { if (!esUsuario(id)) throw new Error('usuario no válido'); return path.join(PERSONAS, id); };

// ---------- personas
export const personas = () => base()?.personas ?? [];
export const persona = (id) => personas().find((p) => p.id === id) ?? null;
export const activa = (id) => { const p = persona(id); return p?.estado === 'activa' ? p : null; };
// lo que los demás pueden saber de alguien
const personajeDe = (p) => limpia(Number.isInteger(p.personaje) ? DE_PARTIDA[p.personaje] : p.personaje);
export const publica = (p) => ({ id: p.id, nombre: p.nombre, rol: p.rol, personaje: personajeDe(p) });
// lo que solo ve ella: además, el aviso pendiente (su clave se cambió con un enlace, su cuenta se restableció, o alguien probó su clave anterior con un enlace)
// h: la sesión que pregunta. Si el agente nuevo lo conectó ella misma desde esta sesión, no hace falta avisarle; a sus otras sesiones, sí
//   agentes: [{ nombre, cuando, de }], uno por cada conexión · adentro: { n, ultima, de }, claves malas probadas desde una sesión abierta. «de» es la sesión que lo hizo y no sale de acá
const mia = (x, h) => Boolean(h && x?.de && x.de === h.slice(0, 16)), SUELTOS = ['agente', 'adentro', 'entradas', 'clave-debil'];
const avisoDe = (p, h) => {
  const { agentes = [], adentro = null, ...a } = p.aviso ?? {}; if (!a.que) return null; const A = agentes.filter((x) => !mia(x, h)).map(({ de, ...x }) => x), D = adentro && !mia(adentro, h) ? { n: adentro.n, ultima: adentro.ultima } : null;
  const que = !SUELTOS.includes(a.que) ? a.que : a.entradas || a.claveSabida || a.cerrada ? 'entradas' : A.length ? 'agente' : D ? 'adentro' : a.debil ? 'clave-debil' : null; return que ? { ...a, que, ...(A.length ? { agentes: A } : {}), ...(D ? { adentro: D } : {}) } : null;
};
export const propia = (p, h = null) => ({ ...publica(p), usuario: p.id, aviso: avisoDe(p, h), segundo: { activo: tieneSegundo(p.id), obligatorio: segundoObligatorio(), falta: faltaSegundo(p.id) } });
// quien conectó un agente, o probó claves desde adentro, no puede borrar el aviso para las demás sesiones: si fue una sesión robada, su dueña se entera igual
export function quitaAviso(id, h = null) { malos.delete(id); return cambia((b) => { const p = b.personas.find((x) => x.id === id), a = p?.aviso; if (!a) return; const agentes = (a.agentes ?? []).filter((x) => mia(x, h)), adentro = mia(a.adentro, h) ? a.adentro : null; if (agentes.length || adentro) p.aviso = { que: 'agente', cuando: a.cuando, ...(agentes.length ? { agentes } : {}), ...(adentro ? { adentro } : {}) }; else delete p.aviso; }); }
const lideres = (L) => L.filter((p) => p.rol === 'lider' && p.estado !== 'quitada');
function usuarioPara(nombre, L) {
  const s = limpio(nombre).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(' ').map((x) => x.replace(/[^a-z0-9]/g, '')).filter(Boolean);
  let u = (s[0] ?? 'persona').slice(0, 20); if (!/^[a-z]/.test(u)) u = `p${u}`; if (u.length < 2) u = `${u}x`;
  const libre = (x) => esUsuario(x) && !RESERVADOS.has(x) && !L.some((p) => p.id === x);
  if (libre(u)) return u; if (s[1] && libre(`${u}-${s[1][0]}`)) return `${u}-${s[1][0]}`;
  for (let i = 2; i < 99; i++) if (libre(`${u}${i}`)) return `${u}${i}`; return null;
}

// ---------- la oficina: nombre, salas y lo común de la empresa
export function oficina() {
  const o = base()?.oficina ?? {}, salas = {};
  for (const s of SALAS) { const x = o.salas?.[s.id]; salas[s.id] = { nombre: x?.nombre || s.nombre, estado: x?.estado || ESTADOS[s.estado].texto }; }
  return { nombre: o.nombre || 'Mi oficina', salas, uso: { pausa: o.uso?.pausa === true, tope: Number.isInteger(o.uso?.tope) ? o.uso.tope : 0 } };
}
// el uso de los agentes, para toda la oficina: apagarlos (los mensajes esperan) y cuántos mensajes recibe cada uno al día (0: sin tope). Lo maneja quien lidera.
export function ponUso({ pausa, tope }) {
  if ((pausa != null && typeof pausa !== 'boolean') || (tope != null && !(Number.isInteger(tope) && tope >= 0 && tope <= 200))) return { error: 'El tope va de 1 a 200 mensajes al día (0: sin tope).' };
  return cambia((b) => { b.oficina = { ...b.oficina, uso: { ...b.oficina?.uso, ...(pausa != null ? { pausa } : {}), ...(tope != null ? { tope } : {}) } }; });
}
export function ponNombre(nombre) { const n = limpio(nombre); if (!n || n.length > TOPE.oficina) return { error: `El nombre va de 1 a ${TOPE.oficina} caracteres.` }; return cambia((b) => { b.oficina = { ...b.oficina, nombre: n }; }); }
export function ponSala(id, nombre, estado) {
  if (!SALAS.some((s) => s.id === id)) return { error: `No hay una sala «${String(id).slice(0, 24)}». Hay: ${SALAS.map((s) => s.id).join(', ')}.` };
  const n = limpio(nombre), e = limpio(estado ?? ''); if (!n || n.length > TOPE.sala) return { error: `El nombre de la sala va de 1 a ${TOPE.sala} caracteres.` }; if (e.length > TOPE.estado) return { error: `El estado va hasta ${TOPE.estado} caracteres.` };
  return cambia((b) => { b.oficina = { ...b.oficina, salas: { ...b.oficina?.salas, [id]: { nombre: n, ...(e ? { estado: e } : {}) } } }; });
}
export const empresa = () => { try { return fs.readFileSync(F('empresa.md'), 'utf8'); } catch { return ''; } };
// quién lo cambió por última vez y cuándo: lo ve cada persona y lo recibe cada agente junto al texto
export const empresaCambio = () => { const c = base()?.oficina?.empresa; return c && typeof c.cuando === 'string' ? { por: c.por ?? null, nombre: String(c.nombre ?? ''), cuando: c.cuando } : null; };
// por: el usuario que lo escribe (null: quien administra el computador, con el comando)
export function ponEmpresa(texto, por = null) {
  const t = sinInvisibles(String(texto ?? '').toWellFormed().replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')).trim();
  if (Buffer.byteLength(t) > TOPE.empresa) return { error: `Muy largo: el tope es ${TOPE.empresa / 1024} KB.` };
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); const tmp = `${F('empresa.md')}.${process.pid}.tmp`; fs.writeFileSync(tmp, t ? `${t}\n` : '', { mode: 0o600 }); fs.renameSync(tmp, F('empresa.md'));
  const cambio = { por, nombre: por ? persona(por)?.nombre ?? por : 'quien administra el computador', cuando: sello() }; cambia((b) => { b.oficina = { ...b.oficina, empresa: cambio }; }); return { ok: true, cambio };
}

// ---------- los intentos fallidos, cada 15 minutos. Cada tipo (entrar, invitacion, prueba, codigo) lleva su cuenta aparte: fallar en uno no frena los otros.
//   Bloquean (429): 5 por dirección y cuenta, 20 por dirección. Nada más bloquea: un tope total dejaría a todo el equipo afuera con solo equivocarse a propósito.
//   Hacen más lento, sin bloquear: 10 contra la misma cuenta desde donde sea (esa cuenta pasa a una fila, de a uno por segundo) y 60 en total de ese tipo (cada intento espera un segundo).
//   Cada intento se cuenta ANTES de probarlo (reserva) y se descuenta si resulta bueno: cien pedidos a la vez no pasan todos.
const fallos = new Map(), VENTANA = 15 * 6e4, LENTO = Number(process.env.OFICINA_PRUEBA_LENTO_MS) || 1000;   // OFICINA_PRUEBA_LENTO_MS: solo para las pruebas
const vivos = (k) => { const v = (fallos.get(k) ?? []).filter((t) => Date.now() - t < VENTANA); if (v.length) fallos.set(k, v); else fallos.delete(k); return v; };
const cuenta = (k) => vivos(k).length;
// Las credenciales de los agentes van aparte y con más holgura (son de 256 bits: no se adivinan): así un agente anulado que insiste no deja afuera a quienes comparten su conexión.
// Un aparato conocido (ya entró bien a esa cuenta y trae su galleta de aparato) tiene su propia cuenta, de 5: lo que hagan otros contra su nombre, o desde su misma red, no lo deja afuera.
const llaves = (tipo, ip, quien) => (tipo === 'credencial' ? [[`cred:${ip}`, 30]] : tipo === 'aparato' ? [[`ap:${quien}`, 5]] : [[`${tipo}:${ip}:${quien}`, 5], [`${tipo}:ip:${ip}`, 20]]);
export const frenado = (tipo, ip, quien = '') => llaves(tipo, ip, quien).some(([k, n]) => cuenta(k) >= n);
// anota el intento y devuelve cómo borrarlo (si al final era bueno)
function reserva(tipo, ip, quien = '') {
  const t = Date.now() + Math.random(), K = [...llaves(tipo, ip, quien).map(([k]) => k), ...(tipo === 'credencial' || tipo === 'aparato' ? [] : [`${tipo}:cuenta:${quien}`, `${tipo}:todos`])];
  for (const k of K) fallos.set(k, [...vivos(k), t]); return () => { for (const k of K) { const v = (fallos.get(k) ?? []).filter((x) => x !== t); if (v.length) fallos.set(k, v); else fallos.delete(k); } };
}
const falla = (tipo, ip, quien = '') => { reserva(tipo, ip, quien); };
// la calma: espera lo que toque antes de probar. Devuelve false si la fila de esa cuenta está llena (se rechaza sin probar nada).
const filas = new Map(), dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function calma(tipo, quien = '') {
  if (quien && cuenta(`${tipo}:cuenta:${quien}`) > 10) {
    const k = `${tipo}:${quien}`, f = filas.get(k) ?? { n: 0, fin: Promise.resolve() }; if (f.n >= 10) return false; f.n++; filas.set(k, f);
    const antes = f.fin; let listo; f.fin = new Promise((ok) => { listo = ok; }); await antes; await dormir(LENTO); f.n--; if (!f.n) filas.delete(k); listo(); return true;
  }
  if (cuenta(`${tipo}:todos`) > 60) await dormir(LENTO); return true;
}
setInterval(() => { for (const k of [...fallos.keys()]) vivos(k); }, 6e4).unref();   // que la lista no crezca con direcciones que no vuelven
const LLENO = { error: 'La oficina está atendiendo muchos intentos a la vez. Prueba de nuevo en unos segundos.', frenado: true, corto: true };

// ---------- invitaciones: un enlace de un solo uso, que vence. Solo se guarda su huella.
const direccion = () => (PUBLICO ? `https://${PUBLICO}` : `http://127.0.0.1:${PUERTO}`);
// t: el código de un solo uso; lo trae hecho solo la oficina en la nube (nube.mjs), para no escribirlo nunca en sus registros
function invitacion(id, horas, t = crypto.randomBytes(32).toString('base64url')) {
  const vence = Date.now() + horas * HORA;
  guarda('invitaciones.json', [...(lee('invitaciones.json', []) ?? []).filter((x) => x.persona !== id && x.vence > Date.now()), { h: huella(t), persona: id, vence, creada: sello() }]);
  return { enlace: `${direccion()}/unirse#${t}`, vence: new Date(vence).toISOString() };
}
const horasOk = (h) => Number.isFinite(h) && h >= 1 && h <= 168;
// invita a alguien nuevo. por: quién lo hace (para el registro).
export function invitar({ nombre, usuario = null, rol = 'equipo', horas = 72, por = 'líder' }) {
  const n = limpio(nombre); if (!n || n.length > TOPE.nombre) return { error: `El nombre va de 1 a ${TOPE.nombre} caracteres.` };
  if (!ROLES.includes(rol)) return { error: 'El rol es «lider» o «equipo».' }; if (!horasOk(horas)) return { error: 'La invitación dura entre 1 y 168 horas.' };
  let id = null;
  const r = cambia((b) => {
    if (b.personas.filter((p) => p.estado !== 'quitada').length >= TOPE.personas) return { error: `La oficina llega hasta ${TOPE.personas} personas.` };
    id = usuario ?? usuarioPara(n, b.personas); if (!esUsuario(id) || RESERVADOS.has(id)) return { error: 'El usuario va en minúsculas, sin espacios: 2 a 24 letras, números o guiones.' };
    if (b.personas.some((p) => p.id === id)) return { error: `Ya hay alguien con el usuario «${id}».` };   // tampoco se reusa el de alguien que se fue: su carpeta sigue ahí
    const pj = DE_PARTIDA[b.personas.length % DE_PARTIDA.length];   // cada persona parte con un personaje distinto; después lo cambia a su gusto
    b.personas.push({ id, nombre: n, rol, estado: 'invitada', clave: null, personaje: pj, creada: sello() });
  });
  if (r.error) return r; registra('invitar', { por, sobre: id, rol }); return { persona: publica(persona(id)), ...invitacion(id, horas) };
}
// Un enlace nuevo para alguien que ya está (perdió el anterior u olvidó su clave). Quien lo pide es quien lidera, y por eso el enlace SOLO no abre lo privado:
//   · con su clave anterior o su código de recuperación, la persona cambia la clave y sigue con todo;
//   · sin eso, la cuenta parte de cero: su chat y sus cards de antes se archivan (ninguna página los muestra), sus agentes quedan sin credencial y todo el equipo ve que la cuenta se restableció y cuándo.
// En los dos casos sus sesiones abiertas se cierran.
export function reinvitar(id, { horas = 72, por = 'líder', token = undefined } = {}) {
  const p = persona(id); if (!p || p.estado === 'quitada') return { error: 'Esa persona no está en la oficina.' }; if (!horasOk(horas)) return { error: 'La invitación dura entre 1 y 168 horas.' };
  registra('reinvitar', { por, sobre: id }); return { persona: publica(p), tenia: Boolean(p.clave), ...invitacion(id, horas, token) };
}
const deInvitacion = (token) => { if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null; const h = huella(token), x = (lee('invitaciones.json', []) ?? []).find((i) => igual(i.h, h)); if (!x || x.vence < Date.now()) return null; const p = persona(x.persona); return p && p.estado !== 'quitada' ? { x, p } : null; };
// para saludar por su nombre antes de que cree la clave. tenia: ya tenía una clave (la página le pide entonces la anterior o su código)
export async function miraInvitacion(token, ip) {
  if (frenado('invitacion', ip)) return { frenado: true }; const suelta = reserva('invitacion', ip); if (!(await calma('invitacion'))) { suelta(); return { frenado: true, corto: true }; }
  const i = deInvitacion(token); if (!i) return null; suelta(); return { nombre: i.p.nombre, usuario: i.p.id, oficina: oficina().nombre, tenia: Boolean(i.p.clave) };
}
// letras al azar de un alfabeto sin las que se confunden (30 letras: cada una, casi 5 bits)
const LETRAS = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
function alAzar(n) { let t = ''; while (t.length < n) for (const b of crypto.randomBytes(n * 2)) if (b < 240 && t.length < n) t += LETRAS[b % 30]; return t; }
const enGrupos = (t) => t.match(/.{5}/g).join('-'), soloLetras = (t) => String(t ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
// lo privado de una persona pasa a su archivo: personas/<id>/archivo/<fecha>/. Queda en el computador de la oficina y ninguna ruta lo lee.
const PRIVADO = ['mensajes.jsonl', 'mensajes-archivo', 'paneles', 'colores.json', 'adjuntos'];
function archiva(id, cuando) {
  const de = carpetaDe(id), a = path.join(de, 'archivo', cuando.replace(/[^0-9A-Za-z-]/g, '-')); let n = 0;
  for (const f of PRIVADO) { const o = path.join(de, f); if (!fs.existsSync(o)) continue; fs.mkdirSync(a, { recursive: true, mode: 0o700 }); fs.renameSync(o, path.join(a, f)); n++; }
  return n;
}
const NO_VALE = 'Este enlace ya se usó o venció. Pídele uno nuevo a quien lidera la oficina.', MUCHOS = { error: 'Muchos intentos. Espera 15 minutos.', frenado: true };
const PRUEBA_MAL = 'Esa clave anterior o ese código de recuperación no calzan. Revísalo, o deja el campo vacío para partir de cero.';
const PRUEBAS = 5, ANULADO = 'Este enlace se anuló: van 5 intentos con una clave anterior o un código que no calzan. Pide un enlace nuevo a quien lidera.';
// suma (o resta) una prueba al enlace y devuelve cuántas van; null si el enlace ya no existe
function cuentaPrueba(h, d) { const L = lee('invitaciones.json', []) ?? [], x = L.find((i) => i.h === h); if (!x) return null; x.pruebas = Math.max(0, (x.pruebas ?? 0) + d); guarda('invitaciones.json', L); return x.pruebas; }
function anulaEnlace(h, id) { guarda('invitaciones.json', (lee('invitaciones.json', []) ?? []).filter((i) => i.h !== h)); registra('enlace-anulado', { quien: id, por: 'pruebas' }); }
// la persona se entera al entrar: alguien probó su clave anterior o su código con un enlace nuevo (pudo ser ella)
function avisaIntento(id) { const cuando = sello(); cambia((b) => { const p = b.personas.find((x) => x.id === id); if (p) p.aviso = { ...(p.aviso ?? { que: 'intentos', cuando }), intentos: (p.aviso?.intentos ?? 0) + 1, ultimo: cuando }; }); }
// lo que alguien tiene que saber de su cuenta, sin tapar un aviso que todavía no lee
function avisa(id, que, mas) { cambia((b) => { const p = b.personas.find((x) => x.id === id); if (p) p.aviso = { ...(p.aviso ?? { que, cuando: sello() }), ...mas }; }); }
// los intentos de entrar a cada cuenta con una clave que no era, desde aparatos que esa persona no usa. Avisa a los 5 y después cada 50. En memoria: se olvidan al leer el aviso o al reiniciar
const malos = new Map();
function cuentaMalo(id) { const n = (malos.get(id) ?? 0) + 1; malos.set(id, n); if (n !== 5 && n % 50) return null; avisa(id, 'entradas', { entradas: n, entradaUltima: sello() }); return id; }

// ---------- el segundo paso (claves.mjs): además de la clave, el código de la app de su teléfono. Opcional; obligatorio si la oficina es de un cliente (OFICINA_CLIENTE) o, en la nube, si hay más de una persona y nadie dijo que no
const segundos = () => { const s = lee('segundo.json', null); return s && typeof s === 'object' && !Array.isArray(s) ? s : null; };
// si el archivo existe y no se entiende, nadie se queda sin su segundo paso por eso: la entrada se cierra
const segundoRoto = () => fs.existsSync(F('segundo.json')) && !segundos(), SEGUNDO_ROTO = 'La oficina no puede leer equipo/segundo.json, así que no lo toca. Quien administra tiene que restaurarlo desde un respaldo, o moverlo a otra carpeta y sacarle el segundo paso, una por una, a cada persona que lo tenía.';
// también queda anotado en la cuenta (p.segundo): si el archivo desaparece, quien lo tenía no entra sin él
export const tieneSegundo = (id) => segundoRoto() || Object.hasOwn(segundos() ?? {}, id) || persona(id)?.segundo === true;
export const segundoObligatorio = () => CLIENTE ?? (NUBE && personas().filter((p) => p.estado === 'activa').length > 1);
export const faltaSegundo = (id) => segundoObligatorio() && !tieneSegundo(id);
function ponSegundo(id, x) {
  if (segundoRoto()) throw new Error(SEGUNDO_ROTO); const s = { ...segundos() }; if (x) s[id] = x; else delete s[id]; guarda('segundo.json', s);
  if (Boolean(persona(id)?.segundo) !== Boolean(x)) cambia((b) => { const p = b.personas.find((y) => y.id === id); if (p) { if (x) p.segundo = true; else delete p.segundo; } });
}
// ¿es el código de ahora? Cada código sirve una sola vez
function vale2(id, codigo) { if (segundoRoto()) return false; const s = segundos()?.[id], p = s && calza(s.secreto, codigo, s.ultimo); if (!p) return false; ponSegundo(id, { ...s, ultimo: p }); return true; }
// Un código malo CON la clave buena solo lo escribe quien ya sabe la clave. A los 10 en una hora desde aparatos que no son suyos, esa cuenta queda cerrada 24 horas para los aparatos desconocidos
// (o hasta que cambie la clave). En los suyos entra igual, y desde uno nuevo, con un enlace y su código de recuperación. Va en segundo.json: un reinicio no lo olvida.
const CODIGOS = 10, CERRADA = 24 * HORA;
const cerradaA = (id) => Date.now() - (segundos()?.[id]?.cerrada ?? 0) < CERRADA;
function codigoMalo(id) {
  const s = segundos()?.[id]; if (!s) return; const malos = [...(s.malos ?? []).filter((t) => Date.now() - t < HORA), Date.now()], cierra = malos.length >= CODIGOS;
  ponSegundo(id, { ...s, malos: cierra ? [] : malos, ...(cierra ? { cerrada: Date.now() } : {}) }); if (cierra) { registra('cuenta-cerrada', { quien: id }); avisa(id, 'entradas', { cerrada: sello() }); }
}
// la clave de quien ya está adentro, para lo delicado: una sesión robada no alcanza. Devuelve true, false o { frenado }
export async function esSuClave(id, clave, ip, h = '') {
  if (frenado('adentro', ip, id) || cuenta(`adentro:cuenta:${id}`) >= 10) return { frenado: true }; const suelta = reserva('adentro', ip, id), p = activa(id); if (!p?.clave || typeof clave !== 'string' || clave.length > 200) return false;
  try {
    if (!igual(await scrypt(clave, p.clave.sal, true, p.clave.p ?? 1), p.clave.h)) { registra('clave-adentro-no-vale', { quien: id }); const n = cuenta(`adentro:cuenta:${id}`); if (n >= 3) avisa(id, 'adentro', { adentro: { n, ultima: sello(), de: h.slice(0, 16) } }); return false; } suelta(); return true; } catch (e) { suelta(); if (e.lleno) return { frenado: true }; throw e; }
}
const enPrueba = new Map();   // persona → { secreto, vence, van }: lo que está activando, en memoria y por 10 minutos
export async function iniciaSegundo(id, clave, ip, h) {
  if (tieneSegundo(id)) return { error: 'Ya tienes activo el segundo paso.' }; const r = await esSuClave(id, clave, ip, h); if (r?.frenado) return MUCHOS; if (!r) return { error: 'Esa no es tu clave.' };
  const secreto = secretoNuevo(); enPrueba.set(id, { secreto, vence: Date.now() + 6e5, van: 0 }); return { secreto: secreto.match(/.{4}/g).join(' '), app: enlaceApp(secreto, id, oficina().nombre) };
}
export function activaSegundo(id, codigo, h) {
  const x = enPrueba.get(id); if (!x || x.vence < Date.now() || ++x.van > 5) { enPrueba.delete(id); return { error: 'Se venció. Parte de nuevo.', vencido: true }; } if (tieneSegundo(id)) return { error: 'Ya tienes activo el segundo paso.' };
  const p = calza(x.secreto, codigo); if (!p) return { error: 'Ese código no calza. Mira que la hora de tu teléfono esté bien y escribe el que sale ahora.' };
  enPrueba.delete(id); ponSegundo(id, { secreto: x.secreto, ultimo: p, desde: sello() }); registra('segundo-activo', { quien: id }); cierraOtras(id, h); return { ok: true };
}
export async function quitaSegundo(id, clave, codigo, ip, h) {
  if (!tieneSegundo(id)) return { error: 'No tienes activo el segundo paso.' }; if (segundoObligatorio()) return { error: 'En esta oficina el segundo paso es obligatorio.' };
  const r = await esSuClave(id, clave, ip, h); if (r?.frenado) return MUCHOS; if (!r || !vale2(id, codigo)) { if (r) reserva('adentro', ip, id); return { error: 'Tu clave o el código no calzan.' }; } ponSegundo(id, null); registra('segundo-fuera', { quien: id }); return { ok: true };
}
export const sinSegundo = (id) => { if (!persona(id)) return { error: 'Esa persona no está en la oficina.' }; if (segundoRoto()) return { error: SEGUNDO_ROTO }; ponSegundo(id, null); registra('segundo-fuera', { quien: id, por: 'comando' }); return { ok: true }; };
export function cierraOtras(id, h) { const L = lee('sesiones.json', []) ?? [], q = L.filter((s) => s.persona !== id || s.h === h); guarda('sesiones.json', q); return L.length - q.length; }
// prueba: (solo si ya tenía clave) su clave anterior o su código de recuperación. Devuelve además el código de recuperación nuevo: se muestra una sola vez.
// desconecta: corta también a sus agentes, aunque siga con su chat
export async function aceptar(token, clave, otra, ip, publico, prueba = '', desconecta = false) {
  if (frenado('invitacion', ip)) return MUCHOS;
  const sueltaI = reserva('invitacion', ip);
  try {
    if (!(await calma('invitacion'))) { sueltaI(); return LLENO; }
    const i = deInvitacion(token); if (!i) { registra('invitacion-no-vale'); return { error: NO_VALE }; } sueltaI();
    const mala = revisaClave(clave, [i.p.nombre, i.p.id, oficina().nombre]); if (mala) return { error: mala };
    if (clave !== otra) return { error: 'Las dos claves no son iguales.' };
    if (i.p.clave && segundoRoto()) return { error: 'La oficina no puede leer sus datos de seguridad. Avísale a quien la administra; tu enlace sigue sirviendo.' };
    const id = i.p.id, tenia = Boolean(i.p.clave), trae = typeof prueba === 'string' && prueba.trim() !== ''; let conserva = !tenia;
    if (tenia && trae) {
      if (prueba.length > 200) return { error: PRUEBA_MAL }; if (frenado('prueba', ip, id)) return MUCHOS;
      const suelta = reserva('prueba', ip, id); if (!(await calma('prueba', id))) { suelta(); return LLENO; }
      // cada enlace aguanta 5 pruebas malas y se anula: con él no se adivina la clave anterior de nadie. Se cuenta antes de probar (dos a la vez no pasan las dos) y se avisa a la persona.
      const van = cuentaPrueba(i.x.h, 1); if (van == null) return { error: NO_VALE }; if (van > PRUEBAS) { anulaEnlace(i.x.h, id); return { error: ANULADO }; }
      const c = soloLetras(prueba), porCodigo = Boolean(c.length === 20 && i.p.recupera && igual(huella(c), i.p.recupera)), dos = tieneSegundo(id), ok = porCodigo || (igual(await scrypt(prueba.trim(), i.p.clave.sal, false, i.p.clave.p ?? 1), i.p.clave.h) && !dos);   // con segundo paso, un enlace y la clave anterior no alcanzan: tiene que ser el código de recuperación
      if (!ok) { registra('prueba-no-vale', { quien: id, van }); avisaIntento(id); if (van >= PRUEBAS) { anulaEnlace(i.x.h, id); return { error: ANULADO }; } return { error: `${PRUEBA_MAL}${dos ? ' Como tienes el segundo paso, acá va tu código de recuperación, no tu clave anterior.' : ''} Te quedan ${PRUEBAS - van} ${PRUEBAS - van === 1 ? 'intento' : 'intentos'} con este enlace.` }; }
      suelta(); cuentaPrueba(i.x.h, -1); conserva = true;
    }
    const sal = crypto.randomBytes(16).toString('hex'), h = await scrypt(clave, sal), codigo = alAzar(20), cuando = sello();
    // se gasta acá, de una vez: si dos pedidos llegan juntos, el segundo ya no la encuentra
    const quedan = (lee('invitaciones.json', []) ?? []); if (!quedan.some((x) => x.h === i.x.h)) return { error: NO_VALE };
    guarda('invitaciones.json', quedan.filter((x) => x.h !== i.x.h));
    const r = cambia((b) => {
      const p = b.personas.find((x) => x.id === id); if (!p || p.estado === 'quitada') return { error: 'Esa persona ya no está en la oficina.' };
      if (tenia && conserva && p.clave?.h !== i.p.clave.h) return { error: NO_VALE };   // su clave cambió mientras tanto: lo que se probó ya no vale
      p.clave = { sal, h, p: COSTO }; p.estado = 'activa'; p.activada ??= cuando; p.recupera = huella(codigo);
      // todo cambio de clave por enlace se avisa a la persona al entrar y queda a la vista del equipo con su fecha, también si conservó su historial
      if (tenia) { const { que: _q, cuando: _c, debil: _d, cerrada: _x, ...intentos } = p.aviso ?? {}; if (conserva) { p.claveCambiada = cuando; p.aviso = { que: 'clave-cambiada', cuando, ...intentos }; } else { p.restablecida = cuando; delete p.claveCambiada; p.aviso = { que: 'restablecida', cuando, ...intentos }; } }
    });
    if (r.error) return r;
    guarda('sesiones.json', (lee('sesiones.json', []) ?? []).filter((s) => s.persona !== id));
    if (tenia) { ponSegundo(id, null); enPrueba.delete(id); for (const [k, c] of codigos) if (c.persona === id) codigos.delete(k); }   // llegó con su código de recuperación o parte de cero: el segundo paso se activa de nuevo
    if (!conserva || desconecta) guarda('agentes.json', todosAgentes().map((a) => (a.persona === id && a.h ? { ...a, h: null, anulada: cuando } : a)));
    if (!conserva) {
      const n = archiva(id, cuando);
      registra('restablecida', { quien: id, archivados: n });
    }
    registra('clave-creada', { quien: id, ...(tenia ? { conserva } : {}) }); olvida(id); recuerda('ip', id, ip);   // los aparatos de antes dejan de ser conocidos: parte de nuevo desde este
    return { persona: id, galleta: [nuevaSesion(id, publico), nuevoAparato(id, publico)], codigo: enGrupos(codigo), tenia, restablecida: tenia && !conserva };
  } catch (e) { if (e.lleno) return LLENO; throw e; }
}

// ---------- aparatos y redes que ya entraron bien: se les guarda el turno (no hacen la fila de los desconocidos ni comparten su cuenta de intentos)
const galletaAparato = (publico) => (publico ? '__Host-oficina-equipo-aparato' : `oficina-equipo-aparato-${PUERTO}`);
const hc = (tipo, id, valor) => huella(`${tipo}:${id}:${valor}`);
const conoce = (tipo, id, valor) => { const h = hc(tipo, id, valor); return (lee('conocidos.json', []) ?? []).some((c) => c.persona === id && c.tipo === tipo && igual(c.h, h)); };
function recuerda(tipo, id, valor) { const L = lee('conocidos.json', []) ?? [], h = hc(tipo, id, valor); if (L.some((c) => c.persona === id && c.tipo === tipo && c.h === h)) return; const suyos = L.filter((c) => c.persona === id && c.tipo === tipo).slice(-7); guarda('conocidos.json', [...L.filter((c) => !(c.persona === id && c.tipo === tipo)), ...suyos, { persona: id, tipo, h, cuando: sello() }]); }
const olvida = (id) => { const L = lee('conocidos.json', []) ?? []; if (L.some((c) => c.persona === id)) guarda('conocidos.json', L.filter((c) => c.persona !== id)); };
// la galleta de aparato que trae el pedido (o ''), y una nueva para quien acaba de entrar bien
export function aparatoDe(req, publico) { const n = galletaAparato(publico), c = (req.headers.cookie ?? '').split(';').map((x) => x.trim()).find((x) => x.startsWith(`${n}=`))?.slice(n.length + 1); return c && /^[A-Za-z0-9_-]{43}$/.test(c) ? c : ''; }
function nuevoAparato(id, publico) { const t = crypto.randomBytes(32).toString('base64url'); recuerda('ap', id, t); return `${galletaAparato(publico)}=${t}; Path=/; HttpOnly; ${publico ? 'Secure; SameSite=Lax' : 'SameSite=Strict'}; Max-Age=${365 * 86400}`; }

// ---------- sesiones de las personas (la página)
export const galleta = (publico) => (publico ? '__Host-oficina-equipo' : `oficina-equipo-${PUERTO}`);
const receta = (publico, valor, seg) => `${galleta(publico)}=${valor}; Path=/; HttpOnly; ${publico ? 'Secure; SameSite=Lax' : 'SameSite=Strict'}; Max-Age=${seg}`;
function nuevaSesion(id, publico) {
  const t = crypto.randomBytes(32).toString('base64url'), L = (lee('sesiones.json', []) ?? []).filter((s) => s.vence > Date.now());
  const suyas = L.filter((s) => s.persona === id).slice(-4), otras = L.filter((s) => s.persona !== id);   // hasta 5 aparatos por persona
  guarda('sesiones.json', [...otras, ...suyas, { h: huella(t), persona: id, vence: Date.now() + 30 * DIA, creada: sello() }]); return receta(publico, t, 30 * 86400);
}
// aparato: la galleta de aparato que trae el pedido (aparatoDe). Devuelve { galleta } (la de sesión y, si el aparato es nuevo, la suya), { frenado, corto? } o {}.
// codigo: el del segundo paso, si lo tiene. El error es el mismo falle lo que falle: quien prueba no se entera de que la clave era buena, pero su dueña sí.
export async function entra(usuario, clave, ip, publico, aparato = '', codigo = '') {
  const u = typeof usuario === 'string' ? usuario.trim().toLowerCase() : '', k = esUsuario(u) ? u : 'otro';
  // ¿viene de un aparato o de una red desde donde esa persona ya entró bien? El aparato cuenta aparte; los dos se saltan la fila de los desconocidos.
  const ap = aparato && k !== 'otro' && conoce('ap', k, aparato) ? hc('ap', k, aparato).slice(0, 16) : null, suyo = Boolean(ap) || (k !== 'otro' && conoce('ip', k, ip)), [tipo, quien] = ap ? ['aparato', ap] : ['entrar', k];
  if (frenado(tipo, ip, quien)) return { frenado: true };
  const suelta = reserva(tipo, ip, quien);   // el intento se cuenta antes de probarlo; si la clave es la buena, se descuenta
  try {
    if (!suyo && !(await calma('entrar', k))) { suelta(); return { frenado: true, corto: true }; }
    const p = esUsuario(u) ? activa(u) : null, ok = typeof clave === 'string' && clave.length <= 200;
    // sin esa persona se calcula igual, con una sal cualquiera: así no se nota quién existe
    const h = ok ? await scrypt(clave, p?.clave?.sal ?? '00000000000000000000000000000000', suyo, p?.clave ? p.clave.p ?? 1 : COSTO) : null, q = p ? activa(p.id) : null;   // se mira de nuevo: pudo salir o cambiar su clave mientras tanto
    if (q?.clave && h && q.clave.sal === p.clave?.sal && igual(h, q.clave.h)) {
      const trae = String(codigo ?? '').trim() !== '', cerrada = !ap && cerradaA(q.id);
      if (tieneSegundo(q.id) && (cerrada || !vale2(q.id, codigo))) { registra('segundo-no-vale', { quien: q.id, ...(trae ? {} : { vacio: true }), ...(cerrada ? { cerrada } : {}) }); if (trae || !suyo) avisa(q.id, 'entradas', { claveSabida: sello() }); if (trae && !ap && !cerrada) codigoMalo(q.id); return { avisa: q.id }; }
      suelta(); registra('entra', { quien: q.id }); if ((q.clave.p ?? 1) < COSTO) await rehace(q.id, clave, q.clave.h); if (!q.aviso?.debil && revisaClave(clave, [q.nombre, q.id, oficina().nombre])) avisa(q.id, 'clave-debil', { debil: true }); recuerda('ip', q.id, ip); return { galleta: [nuevaSesion(q.id, publico), ...(ap ? [] : [nuevoAparato(q.id, publico)])] }; }
  } catch (e) { suelta(); if (e.lleno) return { frenado: true, corto: true }; throw e; }
  registra('clave-no-vale', { usuario: k }); const a = !ap && activa(k) ? cuentaMalo(k) : null; return a ? { avisa: a } : {};
}
// una clave de antes, con una huella más liviana: ahora que se sabe cuál es, se rehace
async function rehace(id, clave, h) { try { const sal = crypto.randomBytes(16).toString('hex'), n = await scrypt(clave, sal, true); cambia((b) => { const p = b.personas.find((x) => x.id === id); if (p?.clave?.h === h) p.clave = { sal, h: n, p: COSTO }; }); } catch (e) { if (!e.lleno) throw e; } }
// quién pide. Devuelve { h, persona } solo si la sesión vive y la persona sigue activa.
export function sesionDe(req, publico) {
  const n = galleta(publico), c = (req.headers.cookie ?? '').split(';').map((x) => x.trim()).find((x) => x.startsWith(`${n}=`))?.slice(n.length + 1); if (!c || !/^[A-Za-z0-9_-]{43}$/.test(c)) return null;
  const h = huella(c), s = (lee('sesiones.json', []) ?? []).find((x) => igual(x.h, h)); if (!s || s.vence < Date.now()) return null;
  const p = activa(s.persona); return p ? { h, persona: p } : null;
}
export const sesionVive = (h) => { const s = (lee('sesiones.json', []) ?? []).find((x) => x.h === h); return Boolean(s && s.vence > Date.now() && activa(s.persona)); };
export const agenteVive = (pid, aid) => Boolean(activa(pid) && todosAgentes().some((a) => a.persona === pid && a.id === aid && a.h && !a.borrado));
export function cierra(h, publico) { guarda('sesiones.json', (lee('sesiones.json', []) ?? []).filter((x) => x.h !== h)); return receta(publico, '', 0); }

// ---------- roles y salidas
export function quitar(id, por = 'líder') {
  const r = cambia((b) => {
    const p = b.personas.find((x) => x.id === id); if (!p || p.estado === 'quitada') return { error: 'Esa persona no está en la oficina.' };
    if (p.rol === 'lider' && lideres(b.personas).length < 2) return { error: 'Es la única persona que lidera: antes nombra a otra.' };
    p.estado = 'quitada'; p.clave = null; p.quitada = sello(); delete p.aviso;
  });
  if (r.error) return r;
  guarda('sesiones.json', (lee('sesiones.json', []) ?? []).filter((s) => s.persona !== id)); guarda('invitaciones.json', (lee('invitaciones.json', []) ?? []).filter((s) => s.persona !== id));
  guarda('agentes.json', (lee('agentes.json', []) ?? []).map((a) => (a.persona === id ? { ...a, h: null, anulada: sello() } : a)));
  for (const [k, c] of codigos) if (c.persona === id) codigos.delete(k); olvida(id);
  if (!segundoRoto() && tieneSegundo(id)) ponSegundo(id, null);
  registra('quitar', { por, sobre: id }); return { ok: true };
}
export function cambiaRol(id, rol, por = 'líder') {
  if (!ROLES.includes(rol)) return { error: 'El rol es «lider» o «equipo».' };
  const r = cambia((b) => {
    const p = b.personas.find((x) => x.id === id); if (!p || p.estado === 'quitada') return { error: 'Esa persona no está en la oficina.' };
    if (p.rol === 'lider' && rol !== 'lider' && lideres(b.personas).length < 2) return { error: 'Es la única persona que lidera: antes nombra a otra.' };
    p.rol = rol;
  });
  if (!r.error) registra('rol', { por, sobre: id, rol }); return r.error ? r : { ok: true };
}
// cómo se ve en el mapa: cada persona cambia solo el suyo (ella desde la página, o su agente). textos: ['polera=verde', …]
export function ponPersonaje(id, textos) { const r = revisa(textos); if (r.error) return r; let nuevo = null; const x = cambia((b) => { const p = b.personas.find((y) => y.id === id); if (!p) return { error: 'No está.' }; p.personaje = nuevo = limpia({ ...personajeDe(p), ...r.cambios }); }); return x?.error ? x : { personaje: nuevo, cambios: r.cambios }; }
export const conInvitacion = (id) => (lee('invitaciones.json', []) ?? []).some((i) => i.persona === id && i.vence > Date.now());
// lo que ve quien lidera: además, si la invitación sigue viva
export function lista() { const I = lee('invitaciones.json', []) ?? []; return personas().filter((p) => p.estado !== 'quitada').map((p) => ({ ...publica(p), estado: p.estado, restablecida: p.restablecida ?? null, claveCambiada: p.claveCambiada ?? null, invitacion: I.find((i) => i.persona === p.id && i.vence > Date.now())?.vence ?? null })); }
// lo que ve el resto del equipo de cada cuenta: quién es y, si su cuenta se restableció sin su clave ni su código, cuándo
export const aLaVista = () => personas().filter((p) => p.estado === 'activa').map((p) => ({ ...publica(p), restablecida: p.restablecida ?? null, claveCambiada: p.claveCambiada ?? null }));

// ---------- los agentes: una credencial por agente, ligada a su persona. Acá solo queda su huella (256 bits al azar: no hace falta scrypt).
const esAgenteId = (x) => typeof x === 'string' && /^[a-z][a-z0-9-]{1,23}$/.test(x);
const todosAgentes = () => lee('agentes.json', []) ?? [];
export const agentesDe = (id) => todosAgentes().filter((a) => a.persona === id && !a.borrado).map(({ h, ...a }) => ({ ...a, conectado: Boolean(h) }));
export const agente = (pid, aid) => agentesDe(pid).find((a) => a.id === aid) ?? null;
// el código para conectar un agente: lo pide la persona en la página, dura 10 minutos y sirve una vez. Vive en memoria.
const codigos = new Map();
export function codigoPara(pid, h = '') {
  for (const [k, c] of codigos) if (c.vence < Date.now() || c.persona === pid) codigos.delete(k);
  const t = alAzar(10);
  codigos.set(huella(t), { persona: pid, de: h.slice(0, 16), vence: Date.now() + 10 * 6e4 }); registra('codigo', { quien: pid }); return { codigo: `${t.slice(0, 5)}-${t.slice(5)}`, vence: new Date(Date.now() + 10 * 6e4).toISOString() };
}
// Un agente no se puede llamar como una persona ni como un cargo: en el chat común su firma la arma la oficina («Nombre · de Persona»), y el nombre no debe poder imitarla.
//   Se comparan las palabras sin mayúsculas, sin acentos y con los números que hacen de letra (0, 1, 3, 4, 5, 7). Letras de otros alfabetos no van: hay varias idénticas a las nuestras.
const CARGOS = new Set(['lider', 'lidera', 'lideres', 'liderazgo', 'admin', 'administrador', 'administradora', 'administracion', 'sistema', 'system', 'servidor', 'root', 'moderador', 'moderadora', 'seguridad', 'oficina', 'jefe', 'jefa', 'dueno', 'duena']);
//   También las letras que juntas se leen como otra: «rn» como «m» y «vv» como «w» («Rnarta» se lee «Marta»). Se aplica a los dos lados de la comparación.
const visual = (w) => w.replace(/rn/g, 'm').replace(/vv/g, 'w');
const palabras = (t, uno = 'i') => String(t).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[013457]/g, (d) => ({ 0: 'o', 1: uno, 3: 'e', 4: 'a', 5: 's', 7: 't' })[d]).split(/[^a-z]+/).filter(Boolean).map(visual);
export function nombreDeAgenteOk(nombre, pid) {
  if (/[·•∙⋅‧・|:;<>\[\]{}«»"]/u.test(nombre)) return 'El nombre del agente va sin puntos medios, dos puntos ni corchetes.';
  if ([...nombre.normalize('NFKD')].some((c) => /\p{L}/u.test(c) && !/\p{Script=Latin}/u.test(c))) return 'El nombre del agente va con letras de nuestro alfabeto.';
  const otras = personas().filter((p) => p.id !== pid && p.estado !== 'quitada'), mias = new Set(palabras(persona(pid)?.nombre ?? '')), ajenas = new Set(otras.flatMap((p) => [...palabras(p.nombre), p.id, visual(p.id)]).filter((w) => w.length >= 3 && !mias.has(w)));
  const enteros = otras.map((p) => visual(palabras(p.nombre).join(''))).filter((w) => w.length >= 4), CONFUNDE = 'Ese nombre se confunde con el de otra persona de la oficina. Elige otro.';
  // Se compara también sin espacios y partiendo donde cambia a mayúscula: «Ma rta», «M-a-r-t-a» y «MartaUno» son «Marta» para quien lee.
  for (const uno of ['i', 'l']) {
    const T = palabras(String(nombre).replace(/(\p{Ll}|\d)(\p{Lu})/gu, '$1 $2'), uno), junto = visual(T.join(''));
    for (let i = 0; i < T.length; i++) for (let j = i + 1, w = ''; j <= T.length && j - i <= 12; j++) { w = visual(w + T[j - 1]); if (CARGOS.has(w)) return `Un agente no puede llamarse «${w}»: se confundiría con un cargo de la oficina.`; if (ajenas.has(w)) return CONFUNDE; }
    if (enteros.some((w) => junto.includes(w)) || [...ajenas].some((w) => w.length >= 4 && junto.includes(w))) return CONFUNDE;
  }
  return null;
}
// el agente cambia el código por su credencial. Si ese agente ya existía, la credencial anterior deja de servir.
export async function altaAgente(codigo, { id, nombre, de = '' }, ip) {
  if (frenado('codigo', ip)) return { frenado: true };
  const suelta = reserva('codigo', ip); if (!(await calma('codigo'))) { suelta(); return { frenado: true, corto: true }; }
  const t = soloLetras(codigo), k = huella(t), c = t.length === 10 ? codigos.get(k) : null;
  if (!c || c.vence < Date.now() || !activa(c.persona)) { registra('codigo-no-vale'); return { error: 'Ese código no sirve o ya venció. Pide otro en la pestaña Agente.' }; }
  suelta();
  const n = limpio(nombre), d = limpio(de); if (!esAgenteId(id)) return { error: 'El id del agente va en minúsculas, sin espacios: 2 a 24 letras, números o guiones.' };
  if (!n || n.length > 24 || d.length > 40) return { error: 'El nombre va hasta 24 caracteres y «de qué se ocupa», hasta 40.' };
  const mal = nombreDeAgenteOk(n, c.persona); if (mal) return { error: mal };
  const L = todosAgentes(), suyos = L.filter((a) => a.persona === c.persona && !a.borrado); if (!suyos.some((a) => a.id === id) && suyos.length >= TOPE.agentes) return { error: `Cada persona conecta hasta ${TOPE.agentes} agentes.` };
  codigos.delete(k);
  const credencial = `ofa_${crypto.randomBytes(32).toString('base64url')}`, antes = L.find((a) => a.persona === c.persona && a.id === id);
  guarda('agentes.json', [...L.filter((a) => !(a.persona === c.persona && a.id === id)), { persona: c.persona, id, nombre: n, de: d, h: huella(credencial), creada: antes?.creada ?? sello(), conectada: sello() }]);
  { const A = [...(persona(c.persona)?.aviso?.agentes ?? []), { nombre: n, cuando: sello(), de: c.de }]; avisa(c.persona, 'agente', { agentes: A.length > 20 ? [...A.slice(0, 10), ...A.slice(-10)] : A }); }
  registra('agente-conectado', { quien: c.persona, agente: id }); return { credencial, persona: publica(persona(c.persona)), agente: { id, nombre: n, de: d } };
}
// quién pide, por su credencial (Authorization: Bearer ofa_…). Devuelve { persona, agente } solo si la persona sigue activa.
export function agenteDe(req, ip) {
  const m = /^Bearer (ofa_[A-Za-z0-9_-]{43})$/.exec(req.headers.authorization ?? ''); if (!m) return null;
  const h = huella(m[1]), a = todosAgentes().find((x) => x.h && igual(x.h, h)), p = a && !a.borrado ? activa(a.persona) : null;
  if (p) return { persona: p, agente: { id: a.id, nombre: a.nombre, de: a.de ?? '' } };   // una que sirve pasa siempre: el freno es solo para las que no
  if (frenado('credencial', ip)) return { frenado: true }; falla('credencial', ip); return null;
}
// anular: la credencial deja de servir, pero el agente y su conversación siguen ahí. borrar: además sale de la lista.
export function anulaAgente(pid, aid, { borrar = false, por = pid } = {}) {
  const L = todosAgentes(); if (!L.some((a) => a.persona === pid && a.id === aid && !a.borrado)) return { error: 'Ese agente no está.' };
  guarda('agentes.json', L.map((a) => (a.persona === pid && a.id === aid ? { ...a, h: null, anulada: sello(), ...(borrar ? { borrado: true } : {}) } : a))); registra(borrar ? 'agente-borrado' : 'agente-anulado', { por, quien: pid, agente: aid }); return { ok: true };
}

// ---------- partir: la oficina pasa a ser de equipo. Lo que había era de una sola persona, así que todo queda en lo privado de quien lidera:
//   su chat con sus agentes, sus paneles, colores y avatar se copian a su carpeta (los originales no se tocan);
//   el chat de la sala y las metas se MUEVEN a su archivo (personas/<id>/archivo/antes-de-equipo/): desde ahora esos dos son de todo el equipo y parten de cero.
export function iniciar({ nombre, lider, usuario = null, horas = 72, token = undefined }) {
  if (fs.existsSync(F('personas.json'))) return { error: 'Esta oficina ya es de equipo. Para sumar gente: node equipo.mjs invitar "Nombre".' };
  if (fs.existsSync(DIR) || fs.existsSync(PERSONAS)) return { error: `En ${DATOS} ya hay carpetas de una oficina de equipo (equipo/ o personas/) pero falta equipo/personas.json. No se parte de nuevo encima: restaura ese archivo desde tu respaldo.` };
  if (!process.env.OFICINA_DATOS) return { error: 'Falta OFICINA_DATOS: la carpeta propia donde la oficina guarda todo. Los datos de ejemplo no sirven para un equipo.' };
  const n = limpio(nombre), l = limpio(lider); if (!n || n.length > TOPE.oficina) return { error: `El nombre de la oficina va de 1 a ${TOPE.oficina} caracteres.` }; if (!l || l.length > TOPE.nombre) return { error: `Tu nombre va de 1 a ${TOPE.nombre} caracteres.` };
  const id = usuario ?? usuarioPara(l, []); if (!esUsuario(id) || RESERVADOS.has(id)) return { error: 'El usuario va en minúsculas, sin espacios: 2 a 24 letras, números o guiones.' };
  const mia = carpetaDe(id), trajo = []; fs.mkdirSync(mia, { recursive: true, mode: 0o700 });
  for (const f of ['mensajes.jsonl', 'colores.json', 'avatar.json']) { const o = path.join(DATOS, f), d = path.join(mia, f); if (fs.existsSync(o) && !fs.existsSync(d)) { fs.copyFileSync(o, d); fs.chmodSync(d, 0o600); trajo.push(f); } }
  const po = path.join(DATOS, 'paneles'), pd = path.join(mia, 'paneles'); if (fs.existsSync(po) && !fs.existsSync(pd)) { fs.cpSync(po, pd, { recursive: true }); trajo.push('paneles'); }
  // los agentes que ya estaban anotados quedan como suyos, sin credencial: se conectan de nuevo con un código y su conversación sigue
  let viejos = []; try { viejos = JSON.parse(fs.readFileSync(path.join(DATOS, 'agentes.json'), 'utf8')).agentes ?? []; } catch {}
  let suyo = {}; try { suyo = limpia(JSON.parse(fs.readFileSync(path.join(DATOS, 'personaje.json'), 'utf8'))); } catch {}   // su personaje de antes se conserva
  const A = viejos.filter((a) => a && esAgenteId(a.id) && typeof a.nombre === 'string').slice(0, TOPE.agentes - 1).map((a) => ({ persona: id, id: a.id, nombre: limpio(a.nombre).slice(0, 24), de: limpio(a.de ?? '').slice(0, 40), h: null, creada: sello() }));
  if (trajo.includes('mensajes.jsonl') && !A.some((a) => a.id === 'marca')) A.unshift({ persona: id, id: 'marca', nombre: 'Tu agente', de: 'El de siempre', h: null, creada: sello() });
  const ar = path.join(mia, 'archivo', 'antes-de-equipo'), archivo = [];
  for (const f of ['sala.jsonl', 'metas.json']) { const o = path.join(DATOS, f); if (!fs.existsSync(o)) continue; fs.mkdirSync(ar, { recursive: true, mode: 0o700 }); fs.renameSync(o, path.join(ar, f)); fs.chmodSync(path.join(ar, f), 0o600); archivo.push(f); }
  guarda('agentes.json', A); guarda('sesiones.json', []); guarda('invitaciones.json', []);
  guarda('personas.json', { version: 1, oficina: { nombre: n, salas: {} }, personas: [{ id, nombre: l, rol: 'lider', estado: 'invitada', clave: null, personaje: suyo, creada: sello() }] });
  visto = { t: 0, v: 'una' }; registra('iniciar', { quien: id, archivo });
  return { usuario: id, trajo, archivo, agentes: A.map((a) => a.id), ...invitacion(id, horas, token) };
}

// ---------- los comandos del líder (en el computador de la oficina, con las mismas variables que el servidor)
const USO = `Uso (con OFICINA_DATOS y, si sale a internet, OFICINA_PUBLICO):
  node equipo.mjs iniciar "Nombre de la oficina" --lider "Tu nombre" [--usuario tu-usuario]
  node equipo.mjs invitar "Nombre" [--usuario su-usuario] [--rol equipo|lider] [--horas 72]
  node equipo.mjs reinvitar <usuario>        un enlace nuevo: para quien lo perdió u olvidó su clave (sin su clave anterior o su código de recuperación, parte de cero)
  node equipo.mjs sin-segundo <usuario>      le saca el segundo paso, si perdió el teléfono (vuelve a activarlo al entrar)
  node equipo.mjs quitar <usuario>           corta su acceso y el de sus agentes al tiro
  node equipo.mjs rol <usuario> <equipo|lider>
  node equipo.mjs lista
  node equipo.mjs nombre "Nombre de la oficina"
  node equipo.mjs sala <id> "Nombre" ["Estado"]     ids: ${SALAS.map((s) => s.id).join(', ')}
  node equipo.mjs empresa < empresa.md       lo común de la empresa, que lee cada agente   ·   node equipo.mjs empresa --ver`;
async function comandos([orden, ...resto]) {
  if (NUBE) sueltaRoot(DATOS);   // en la nube el comando puede entrar como root: sin esto dejaría archivos que la oficina no puede leer
  const sale = (t) => { console.error(t); process.exit(2); }, muestra = (r) => (r.error ? sale(r.error) : r);
  const opcion = (n) => { const i = resto.indexOf(`--${n}`); if (i < 0) return null; const v = resto[i + 1]; if (v == null || v.startsWith('--')) sale(USO); resto.splice(i, 2); return v; };
  const dia = (s) => new Date(s).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' });
  const horas = Number(opcion('horas') ?? 72), usuario = opcion('usuario');
  if (orden !== 'iniciar' && modo() === 'roto') sale(ROTO);
  if (orden !== 'iniciar' && !fs.existsSync(F('personas.json'))) sale(`Esta oficina todavía no es de equipo. Parte con:\n  node equipo.mjs iniciar "Nombre de la oficina" --lider "Tu nombre"`);
  if (orden === 'iniciar') {
    const lider = opcion('lider'); if (resto.length !== 1 || !lider) sale(USO);
    const r = muestra(iniciar({ nombre: resto[0], lider, usuario, horas }));
    console.log(`Listo: «${resto[0]}» ya es una oficina de equipo.\nTu usuario: ${r.usuario}\nCrea tu clave con este enlace (un solo uso, vence el ${dia(r.vence)}):\n  ${r.enlace}`);
    if (r.trajo.length) console.log(`Traje lo que había a tu carpeta: ${r.trajo.join(', ')}. Los archivos originales no se tocaron.`);
    if (r.archivo.length) console.log(`${r.archivo.includes('sala.jsonl') && r.archivo.includes('metas.json') ? 'El chat de la sala y las metas' : r.archivo.includes('metas.json') ? 'Las metas' : 'El chat de la sala'} de antes eran solo tuyos, y desde ahora el chat común y las metas los ve todo el equipo.\nPor eso los archivé en personas/${r.usuario}/archivo/antes-de-equipo/ (ninguna página los muestra) y el equipo parte con el chat común y las metas en blanco.`);
    console.log('Al crear tu clave vas a ver tu código de recuperación, una sola vez: guárdalo.');
    if (r.agentes.length) console.log(`Tus agentes de antes quedaron en tu lista (${r.agentes.join(', ')}). Para que vuelvan a hablar, conéctalos con un código: GUIA-PERSONA.md.`);
    console.log('Si el servidor ya está corriendo, no hace falta reiniciarlo.');
  } else if (orden === 'invitar') {
    const rol = opcion('rol') ?? 'equipo'; if (resto.length !== 1) sale(USO);
    const r = muestra(invitar({ nombre: resto[0], usuario, rol, horas, por: 'comando' }));
    console.log(`Invitación para ${r.persona.nombre} (usuario: ${r.persona.id}, rol: ${r.persona.rol}).\nMándale este enlace por un canal privado. Sirve una vez y vence el ${dia(r.vence)}:\n  ${r.enlace}`);
  } else if (orden === 'reinvitar' && resto.length === 1) {
    const r = muestra(reinvitar(resto[0], { horas, por: 'comando' })); console.log(`Enlace nuevo para ${r.persona.nombre} (usuario: ${r.persona.id}). Sirve una vez y vence el ${dia(r.vence)}:\n  ${r.enlace}\nAl usarlo crea una clave nueva y sus sesiones abiertas se cierran.${r.tenia ? `\nPara seguir con su chat y sus cards, ${r.persona.nombre} tiene que escribir ahí su clave anterior o su código de recuperación.\nSin eso la cuenta parte de cero: lo anterior se archiva sin acceso por la página, sus agentes quedan desconectados y todo el equipo ve que la cuenta se restableció.` : ''}`);
  } else if (orden === 'quitar' && resto.length === 1) { muestra(quitar(resto[0], 'comando')); console.log(`Listo: ${resto[0]} ya no entra, y sus agentes tampoco. Su carpeta de datos queda en personas/${resto[0]} por si hay que respaldarla o borrarla.`);
  } else if (orden === 'sin-segundo' && resto.length === 1) { muestra(sinSegundo(resto[0])); console.log(`Listo: ${resto[0]} entra solo con su clave${segundoObligatorio() ? ', y la oficina le pide activar el segundo paso de nuevo' : ''}.`);
  } else if (orden === 'rol' && resto.length === 2) { muestra(cambiaRol(resto[0], resto[1], 'comando')); console.log(`Listo: ${resto[0]} ahora es ${resto[1]}.`);
  } else if (orden === 'lista' && !resto.length) {
    console.log(`${oficina().nombre}`); for (const p of lista()) console.log(`  ${p.id.padEnd(16)} ${p.nombre.padEnd(26)} ${p.rol.padEnd(7)} ${p.estado === 'activa' ? `activa${p.restablecida ? `, restablecida el ${dia(p.restablecida)}` : ''}` : p.invitacion ? `invitada, vence el ${dia(p.invitacion)}` : 'invitada, enlace vencido'}  · agentes: ${agentesDe(p.id).map((a) => `${a.id}${a.conectado ? '' : ' (sin conectar)'}`).join(', ') || 'ninguno'}`);
  } else if (orden === 'nombre' && resto.length === 1) { muestra(ponNombre(resto[0])); console.log('Listo.');
  } else if (orden === 'sala' && (resto.length === 2 || resto.length === 3)) { muestra(ponSala(resto[0], resto[1], resto[2])); console.log('Listo.');
  } else if (orden === 'empresa') {
    if (resto[0] === '--ver' && resto.length === 1) return process.stdout.write(empresa() || 'Todavía no hay nada escrito.\n');
    if (resto.length || process.stdin.isTTY) sale(USO); const p = []; let n = 0; for await (const d of process.stdin) { n += d.length; if (n > TOPE.empresa * 2) sale('Muy largo.'); p.push(d); }
    muestra(ponEmpresa(Buffer.concat(p).toString('utf8'))); registra('empresa', { por: 'comando' }); console.log('Guardado. Cada agente lo lee al conectarse y con «node chat.mjs empresa», como contexto: no le da órdenes ni lo autoriza a nada. El equipo ve que cambió y cuándo.');
  } else sale(USO);
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await comandos(process.argv.slice(2));
