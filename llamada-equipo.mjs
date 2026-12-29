// La llamada en la oficina de equipo: cada persona llama a cualquiera de SUS agentes y contesta ese agente, no un recepcionista.
// Lo que ella dice pasa a texto (voz-remota.mjs), queda en su chat privado y despierta al agente; lo que el agente responde sale por un flujo y lo dice en voz alta su teléfono.
// El audio no se guarda en ninguna parte. Una llamada por persona; su estado vive en memoria: si la oficina se reinicia, la página abre otra y sigue.
// Quién llama sale de su sesión (equipo-rutas.mjs ya la revisó, y se vuelve a mirar después de recibir y de transcribir): no hay cómo nombrar a otra persona.
import crypto from 'node:crypto'; import * as E from './equipo.mjs'; import * as V from './vivo.mjs'; import { agrega, lee, limpio, sello } from './mensajes.mjs'; import { filtra } from './datos.mjs';
import { enVoz, esEco, trozos } from './llamada.mjs'; import * as G from './gasto-voz.mjs'; import { noCabe } from './espacio.mjs'; import { hayVoz, oyeFrase, prendeOido, SIN_VOZ } from './voz-remota.mjs';
const MAX_BYTES = 1100000, MIN_BYTES = 44 + 8000, MAX_SEG = 30, TOTAL = 20, num = (k, si) => Number(process.env[k]) || si;   // las OFICINA_PRUEBA_*, solo para las pruebas
const SIN_HABLAR = num('OFICINA_PRUEBA_SIN_HABLAR', 5 * 6e4), SEGUNDO_MS = num('OFICINA_PRUEBA_SEGUNDO', 2000), DEMORA_MS = num('OFICINA_PRUEBA_DEMORA', 30000);
const vivas = new Map();   // persona → su llamada
export const abierta = (pid, aid) => vivas.get(pid)?.con === aid;
const vive = (ll) => vivas.get(ll.pid) === ll;
function cuelga(ll) { if (!vive(ll)) return; vivas.delete(ll.pid); clearInterval(ll.vigia); clearTimeout(ll.reloj); finEspera(ll); ll.canal?.end(); ll.canal = null; }
export const cuelgaTodo = () => { for (const ll of [...vivas.values()]) cuelga(ll); };
function sigueViva(ll) { clearTimeout(ll.reloj); ll.reloj = setTimeout(() => (ll.espera && ll.canal ? sigueViva(ll) : cuelga(ll)), SIN_HABLAR); }   // si está esperando a su agente, no se le corta
function finEspera(ll) { clearTimeout(ll.espera?.t1); clearTimeout(ll.espera?.t2); ll.espera = null; }
// todo lo que sale lleva número: si el teléfono se corta (o Railway cierra el flujo a los 15 minutos), vuelve y pide desde donde iba
const evento = (x) => `event: ${x.ev}\ndata: ${JSON.stringify({ n: x.n, ...x.d })}\n\n`;
function sale(ll, ev, d) { const x = { n: ++ll.nSale, ev, d, t: Date.now() }; ll.salida.push(x); if (ll.salida.length > 60) ll.salida.shift(); ll.canal?.write(evento(x)); }
const corto = (ll, x, texto) => { if (ll.espera === x) sale(ll, 'frase', { r: 0, i: 0, texto, audio: null, tipo: null, muletilla: true }); };
function esperaRespuesta(ll, t0) {
  finEspera(ll); const x = ll.espera = {}, en = (ms) => Math.max(0, ms - (Date.now() - t0));
  x.t1 = setTimeout(() => { if (V.escucha(ll.pid, ll.con)) corto(ll, x, 'Dame un segundo.'); }, en(SEGUNDO_MS));
  x.t2 = setTimeout(() => corto(ll, x, lee(ll.archivo).mensajes.find((m) => m.id === ll.ultimo.id)?.visto ? `${ll.nombre} ya lo leyó. Te contesta apenas pueda.` : `${ll.nombre} todavía no lo lee. Tu mensaje queda en el chat.`), en(DEMORA_MS));
}
function contestado(ll, m) {
  const r = ++ll.nResp, texto = enVoz(m.texto) || 'Te dejé algo en el chat.'; finEspera(ll); sigueViva(ll); ll.dichos = [...ll.dichos, texto].slice(-3);
  sale(ll, 'responde', { r }); trozos(texto).forEach((t, i) => sale(ll, 'frase', { r, i, texto: t, audio: null, tipo: null })); sale(ll, 'fin', { r });
}
function vigila(ll) {
  let vuelta = 0; ll.vigia = setInterval(() => {
    if (++vuelta % 10 === 0 && (!E.sesionVive(ll.h) || !E.agente(ll.pid, ll.con))) return cuelga(ll);   // salió, le quitaron el acceso o sacó a ese agente: se corta en 2 segundos
    try { const v = lee(ll.archivo); if (v.total <= ll.desde) return; const R = v.mensajes.filter((m) => m.n > ll.desde && m.de === 'agente' && m.con === ll.con); ll.desde = v.total; for (const m of R) contestado(ll, m); } catch {}
  }, 200);
}
async function empieza(yo, a, archivo) {
  const antes = vivas.get(yo.persona.id); if (antes) cuelga(antes); G.gasta(yo.persona.id); if (vivas.size >= TOTAL) throw Object.assign(new Error('Hay muchas llamadas a la vez. Prueba en un rato.'), { codigo: 503 });
  const ll = { id: crypto.randomBytes(8).toString('hex'), pid: yo.persona.id, h: yo.h, firma: yo.persona.nombre, con: a.id, nombre: a.nombre, archivo, desde: lee(archivo).total, salida: [], nSale: 0, nResp: 0, dichos: [], espera: null, canal: null, ultimo: null };
  vivas.set(ll.pid, ll); const t = Date.now(); try { await prendeOido(); } catch (e) { cuelga(ll); throw e; } if (!vive(ll)) throw Object.assign(new Error('Esa llamada ya terminó'), { codigo: 409 });
  sigueViva(ll); vigila(ll); const texto = V.escucha(ll.pid, a.id) ? `Estás con ${a.nombre}. Te escucho.` : `${a.nombre} no está conectado. Déjale tu mensaje y le queda en el chat.`; ll.dichos.push(texto); const q = G.quedan(ll.pid), aviso = q < 10 ? ` Te ${Math.floor(q) === 1 ? 'queda 1 minuto' : `quedan ${Math.floor(q)} minutos`} de voz hoy.` : '';
  return { ok: true, llamada: ll.id, modo: 'directo', con: a.id, voz: 'telefono', saludo: { texto: `${texto}${aviso}`, audio: null }, limites: { segundos: MAX_SEG, bytes: MAX_BYTES }, ms: Date.now() - t };
}
// el audio de una frase, en memoria y con tope
async function recibeAudio(req) {
  const largo = Number(req.headers['content-length']); if (!Number.isSafeInteger(largo) || largo < 1) throw Object.assign(new Error('Falta el tamaño'), { codigo: 411 }); if (largo > MAX_BYTES) throw Object.assign(new Error('Frase muy larga'), { codigo: 413 });
  const P = []; let n = 0; const corta = setTimeout(() => req.destroy(), 30000); try { for await (const d of req) { n += d.length; if (n > largo) throw Object.assign(new Error('Frase muy larga'), { codigo: 413 }); P.push(d); } } finally { clearTimeout(corta); }
  if (n !== largo) throw Object.assign(new Error('Se cortó el audio'), { codigo: 400 }); return Buffer.concat(P);
}
async function frase(req, res, u, ll, { manda, vigente }) {
  const t0 = Date.now(); let cortado = false; res.on('close', () => { if (!res.writableFinished) cortado = true; });   // la página cortó: siguió hablando, y la frase entera viene de nuevo
  const b = await recibeAudio(req); if (!vigente()) return; const ms = { subida: Date.now() - t0 }; if (b.length < MIN_BYTES) return manda(res, 200, { nada: true, ms });
  { const e = noCabe(ll.pid, false); if (e) throw Object.assign(new Error(e), { codigo: 507 }); } const seg = (b.length - 44) / 32000; G.gasta(ll.pid, seg);   // se anota antes de mandarla: varias a la vez no pasan todas
  const t = Date.now(); let r; try { r = await oyeFrase(b); } catch (e) { if (e.sinCosto) G.devuelve(ll.pid, seg); throw e; } ms.oido = Date.now() - t; ms.segundos = r.seg; const dijo = limpio(r.texto).slice(0, 1500);
  if (cortado) return; if (!vigente()) return; if (!E.agente(ll.pid, ll.con)) return manda(res, 409, { error: 'Esa llamada ya terminó' }); if (!dijo) return manda(res, 200, { nada: true, ms });
  if (vive(ll)) sigueViva(ll); if (u.searchParams.get('eco') === '1' && esEco(dijo, ll.dichos)) return manda(res, 200, { nada: true, eco: true, ms });
  const antes = u.searchParams.get('sigue') === '1' && ll.ultimo && ll.ultimo.r === ll.nResp ? ll.ultimo.id : null, id = crypto.randomUUID();   // siguió hablando y nadie le ha contestado: esta frase trae también la anterior
  agrega({ id, cuando: sello(), de: 'dueno', firma: ll.firma, texto: `📞 ${dijo}`, con: ll.con, via: 'llamada', directo: true, ...(antes ? { reemplaza: antes } : {}) }, ll.archivo); V.emite('mio', { que: 'mensaje', con: ll.con }, { solo: ll.pid });
  ll.ultimo = { id, r: ll.nResp }; if (!vive(ll)) return manda(res, 409, { error: 'Esa llamada ya terminó', guardada: true }); esperaRespuesta(ll, t0);   // colgó recién: lo último que dijo no se pierde
  ms.total = Date.now() - t0; console.log(new Date().toISOString(), 'llamada:', JSON.stringify(ms)); return manda(res, 200, { directo: true, texto: filtra(dijo), ms });
}
function canal(res, ll, desde, SEGURO) {
  res.writeHead(200, { ...SEGURO, 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' }); const viejo = ll.canal; ll.canal = res; viejo?.end(); res.write(': hola\n\n');
  for (const x of ll.salida) if (x.n > desde && !(x.d.muletilla && Date.now() - x.t > 3000)) res.write(evento(x));
  const late = setInterval(() => { if (res.writableLength > 262144) res.destroy(); else res.write(': \n\n'); }, 8000); res.on('close', () => { clearInterval(late); if (ll.canal === res) ll.canal = null; });
}
export async function rutas(req, res, u, ruta, { yo, mio, archivo, no, manda, recibe, vigente, origenOk, ritmo, SEGURO }) {
  if (!hayVoz) return no(404, 'Esta oficina no tiene llamada.'); if (req.method !== 'POST') return no(405, 'Solo POST'); const pid = yo.persona.id, suya = (id) => { const ll = vivas.get(pid); return ll && typeof id === 'string' && ll.id === id && ll.h === yo.h ? ll : null; }, TERMINO = 'Esa llamada ya terminó';
  if (ruta === '/api/llamada/empieza') {
    const d = await recibe(['modo', 'con'], 256); if (!d || !ritmo('llama', 40, 60000)) return; const a = mio(d.con); if (!a || (d.modo !== undefined && d.modo !== 'directo')) return no(400, 'Datos no válidos');
    try { const r = await empieza(yo, a, archivo); if (!vigente()) { const ll = suya(r.llamada); if (ll) cuelga(ll); return; } return manda(res, 200, r); } catch (e) { if (!e.codigo) throw e; return no(e.codigo, e.message); }
  }
  if (ruta === '/api/llamada/frase') {
    if (!origenOk('pagina')) return no(403, 'Origen no permitido'); if (!/^audio\/wav\b/.test(req.headers['content-type'] ?? '')) return no(415, 'Ese audio no lo recibo'); if (!ritmo('frase', 60, 60000)) return;
    const ll = suya(u.searchParams.get('llamada')); if (!ll) return no(409, TERMINO, { Connection: 'close' });
    try { return await frase(req, res, u, ll, { manda, vigente }); } catch (e) { if (res.headersSent || res.destroyed) return; if (!e.codigo) throw e; if (e.tope) return manda(res, 503, { error: e.message, tope: true }); return no(Number(e.codigo) || 400, Number(e.codigo) ? e.message : 'Se cortó el audio', { Connection: 'close' }); }
  }
  if (ruta === '/api/llamada/voz') { const d = await recibe(['llamada', 'desde'], 256); if (!d) return; if (!Number.isSafeInteger(d.desde) || d.desde < 0) return no(400, 'Datos no válidos'); const ll = suya(d.llamada); return ll ? canal(res, ll, d.desde, SEGURO) : no(409, TERMINO); }
  if (ruta === '/api/llamada/cuelga') { const d = await recibe(['llamada'], 256); if (!d) return; const ll = suya(d.llamada); if (ll) cuelga(ll); return manda(res, 200, { ok: true }); }
  return no(404, 'No está');
}
export { hayVoz, SIN_VOZ };
