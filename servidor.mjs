// «Mi oficina» · servidor local. Node puro, solo en 127.0.0.1 (salvo con OFICINA_NUBE=railway: RAILWAY.md y nube.mjs). Lee las fuentes; escribe líneas en decisiones.jsonl y mensajes.jsonl, y guarda lo que subes (subidas.mjs).
// La llamada en vivo (llamada.mjs) levanta tres procesos hijos mientras se usa: whisper, la voz y el recepcionista.
//   node servidor.mjs          → http://127.0.0.1:3064   (otro puerto: OFICINA_PUERTO=3075 node servidor.mjs)
// Si la expones a internet con un túnel, pon tu dominio en OFICINA_PUBLICO: desde ahí todo pide la clave (candado.mjs). En este computador no pide clave.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { estado, tapado, RUTAS } from './datos.mjs';
import { agentes, delDueno, esCon, esId, limpio, nuevos, sello, pinta as pintaAgente, CON, COLORES, MAX } from './mensajes.mjs';
import { subir, desdeDe } from './subidas.mjs'; import * as EN from './envios.mjs'; import * as A from './adjuntos.mjs'; import * as AR from './adjuntos-rutas.mjs';
import { conPiezas, rutaPiezas, destino, destinoDe, sirve } from './piezas.mjs'; import { rutaLamina } from './carruseles.mjs';
import { sesion, entra, crea, cierra, frenado, ipDe, aparatoDe, pEntrar, pCrear } from './candado.mjs';
import { llamada, transcribe as oye } from './llamada.mjs'; import { leeMetas, ejemplo as metasEjemplo } from './metas.mjs';
import { agenda } from './agenda.mjs';
import { RESPUESTAS, publicado, respuestas, conEstado, conPedidos, delEstado, busca, anota, huella, ejemplo as panelEjemplo, DECISION, MASINFO } from './paneles.mjs'; import crypto from 'node:crypto';
import { enLinea, reunionAhoraDe, ajustes } from './enlinea.mjs'; import { rutaEstados, deAgentes } from './estados.mjs'; import { getEventos, medianoche, fechaLocal, sumarDias } from './agenda.mjs';   // la oficina en línea: el avatar y el chat de la sala
import { HOST, PUERTO, PUBLICO, DATOS, DUENO, NUBE, MANTENCION } from './ajustes.mjs'; import { prepara, apagaLimpio } from './nube.mjs';
import { esEquipo, modo, ROTO } from './equipo.mjs'; import { rutasEquipo } from './equipo-rutas.mjs';   // la oficina de equipo (EQUIPO.md): varias personas, cada una con su clave y sus agentes
const PUB = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const TIPO = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' };
// transcribe(archivo) → { texto, ms }: el oído de la llamada, en este computador. OFICINA_PRUEBA_TRANSCRIBE («texto|ms») solo para las pruebas automáticas: responde eso sin oír nada.
const transcribe = process.env.OFICINA_PRUEBA_TRANSCRIBE ? async () => { const [texto, ms = '0'] = process.env.OFICINA_PRUEBA_TRANSCRIBE.split('|'); await new Promise((ok) => setTimeout(ok, Number(ms))); return { texto, ms: Number(ms) }; } : NUBE ? null : oye;   // en la nube no hay oído: el agente recibe el audio sin el texto
const SEGURO = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; frame-src 'self'; media-src 'self' blob:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" };
const manda = (res, codigo, cuerpo, tipo = 'application/json; charset=utf-8', extra = {}) => { res.writeHead(codigo, { 'Content-Type': tipo, 'Cache-Control': 'no-store', ...SEGURO, ...extra }); res.end(typeof cuerpo === 'string' || Buffer.isBuffer(cuerpo) ? cuerpo : JSON.stringify(cuerpo)); };
// caché de 20 segundos; una decisión la borra
let cache = null, cuando = 0, enCurso = null;
async function lee() { if (cache && Date.now() - cuando < 20000) return cache; enCurso ??= estado().then(conPiezas).then((e) => { e.dueno = DUENO; cache = e; cuando = Date.now(); return e; }).finally(() => { enCurso = null; }); return enCurso; }
const tarjetas = (e) => [...e.espera.items, ...e.tarjetasReel, ...e.interesados.items, ...e.ideas.items, ...e.studio.guiones.items, ...e.studio.grabar.items, ...e.studio.carruseles.items];
const DECISIONES = ['dale', 'cambiar', 'despues', 'descartar', 'deshacer'];
// Un pedido (JSON o formulario) tiene 15 segundos para terminar de llegar; si no, se responde 408 y se corta. Así nadie deja un pedido a medias esperando su momento.
// (Las subidas de archivos y de audio van por su propio camino y tienen su propio control.) OFICINA_PRUEBA_CUERPO_MS: solo para las pruebas.
const PLAZO_CUERPO = Number(process.env.OFICINA_PRUEBA_CUERPO_MS) || 15000;
const cuerpo = (req, tope = 4096) => new Promise((ok, mal) => {
  let n = 0, cortado = false; const p = [], reloj = setTimeout(() => { p.length = 0; mal(Object.assign(new Error('tardó demasiado'), { codigo: 408 })); setTimeout(() => req.destroy(), 250).unref(); }, PLAZO_CUERPO);
  req.on('data', (d) => { n += d.length; if (n > tope) { p.length = 0; clearTimeout(reloj); if (!cortado) { cortado = true; mal(Object.assign(new Error('muy largo'), { codigo: 413 })); setTimeout(() => req.destroy(), 250).unref(); } } else p.push(d); });
  req.on('end', () => { clearTimeout(reloj); ok(Buffer.concat(p).toString('utf8')); }); req.on('error', (e) => { clearTimeout(reloj); mal(e); });
});
// por internet, la sesión se mira de nuevo después de recibir el pedido: si se cerró en el camino, no se ejecuta
const vigente = (req) => !req.publico || Boolean(sesion(req));
const origenOk = (req) => { const o = req.headers.origin; return req.publico ? o === `https://${PUBLICO}` : !o || MIOS.has(o.replace(/^http:\/\//, '')); };
// los mismos controles para todo lo que escribe: tipo, origen, tamaño y campos. Devuelve null si ya respondió que no.
async function recibe(req, res, campos, tope) {
  if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) return manda(res, 415, { error: 'Solo JSON' }), null;
  if (!origenOk(req)) return manda(res, 403, { error: 'Origen no permitido' }), null;
  let d; try { d = JSON.parse(await cuerpo(req, tope)); } catch (e) { return manda(res, e.codigo ?? 400, { error: e.codigo === 408 ? 'El pedido tardó demasiado en llegar' : 'No se pudo leer' }, undefined, e.codigo === 408 ? { Connection: 'close' } : {}), null; }
  if (!vigente(req)) return manda(res, 401, { error: 'Falta la clave' }), null;
  if (!d || typeof d !== 'object' || Array.isArray(d) || Object.keys(d).some((k) => !campos.includes(k))) return manda(res, 400, { error: 'Campos no válidos' }), null;
  return d;
}
// Una respuesta que se reintenta trae el mismo «envio» (public/envia.js): se anota una vez, aunque la primera haya llegado y se perdiera el «ok», o el servidor se haya reiniciado al medio.
const ENVIOS = new Map(); let sinLeerEnvios = true;
function yaVino(id) {
  if (sinLeerEnvios) { sinLeerEnvios = false; for (const f of [RUTAS.decisiones, RESPUESTAS]) try { for (const l of fs.readFileSync(f, 'utf8').trim().split('\n').slice(-2000)) { const m = l.match(/"envio":"([0-9a-f-]{36})"/); if (m) ENVIOS.set(m[1], true); } } catch {} }
  return ENVIOS.has(id);
}
async function unaVez(d, res, hace) {
  const id = d.envio; if (id === undefined) return hace(); if (!esId(id)) return manda(res, 400, { error: 'Datos no válidos' });
  if (yaVino(id)) { if (await ENVIOS.get(id)) return manda(res, 200, { ok: true, repetido: true }); if (ENVIOS.has(id)) return unaVez(d, res, hace); }
  let fin; const p = new Promise((ok) => { fin = ok; }); ENVIOS.set(id, p); let bien = false;
  try { await hace(); bien = res.statusCode === 200; } finally { if (bien) ENVIOS.set(id, true); else ENVIOS.delete(id); fin(bien); }
}
async function decidir(req, res) { const d = await recibe(req, res, ['id', 'que', 'decision', 'comentario', 'envio']); if (d) await unaVez(d, res, () => decideUna(d, res)); }
async function decideUna(d, res) {
  const { id, decision, comentario = '' } = d;
  if (typeof id !== 'string' || !/^[a-z]+-[0-9a-f]{10}$/.test(id) || !DECISIONES.includes(decision) || typeof comentario !== 'string' || comentario.length > 600) return manda(res, 400, { error: 'Datos no válidos' });
  if (decision === 'cambiar' && !comentario.trim()) return manda(res, 400, { error: 'Falta decir qué cambiamos' });
  const t = tarjetas(await lee()).find((x) => x.id === id); if (!t) return manda(res, 404, { error: 'Esa tarjeta ya no está' });
  const f = new Date(), z = new Date(f - f.getTimezoneOffset() * 6e4).toISOString().slice(0, 19), linea = { cuando: `${z}${f.getTimezoneOffset() > 0 ? '-' : '+'}${String(Math.abs(f.getTimezoneOffset()) / 60 | 0).padStart(2, '0')}:00`, id, que: `${t.etiqueta}: ${t.titulo}`, decision, comentario: comentario.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim(), ...(d.envio ? { envio: d.envio } : {}) };
  fs.mkdirSync(path.dirname(RUTAS.decisiones), { recursive: true }); fs.appendFileSync(RUTAS.decisiones, `${JSON.stringify(linea)}\n`, { mode: 0o600 }); cache = null;
  // descartar y recuperar le llegan al agente por el chat: es lo que tiene que cerrar, o volver a abrir, en todos lados
  const no = decision === 'descartar', vuelve = decision === 'deshacer' && t.decidido?.decision === 'descartar'; if (no || vuelve) delDueno(d.envio ?? crypto.randomUUID(), `📋 ${no ? 'Descartar' : 'Recuperar'}: ${t.titulo.replace(/\s+/g, ' ').slice(0, 300)}${vuelve ? '. Vuelve a estar en juego.' : limpio(comentario) ? ` (comentario: ${limpio(comentario).replace(/\s+/g, ' ')})` : ''}`);
  return manda(res, 200, { ok: true });
}
// el chat: GET trae lo que hay después de la línea «desde»; POST guarda uno tuyo. 2.000 caracteres caben de sobra en 16 KB.
async function mensajes(req, res, u) {
  const conOk = (c) => esCon(c) && agentes().some((a) => a.id === c);   // solo conversaciones de agentes anotados
  if (req.method === 'GET') { const d = u.searchParams.get('desde') ?? '0', c = u.searchParams.get('con') ?? CON; return /^\d{1,9}$/.test(d) && conOk(c) ? manda(res, 200, { ahora: sello(), ...nuevos(Number(d), c) }) : manda(res, 400, { error: 'Datos no válidos' }); }
  if (req.method !== 'POST') return manda(res, 405, { error: 'Solo GET o POST' });
  const d = await recibe(req, res, ['id', 'texto', 'con', 'adjuntos'], 16384); if (!d) return; const con = d.con ?? CON;
  const texto = typeof d.texto === 'string' ? limpio(d.texto) : ''; const ids = d.adjuntos ?? [];
  if (!esId(d.id) || typeof d.texto !== 'string' || d.texto.length > MAX || !conOk(con) || !Array.isArray(ids) || ids.length > A.MAX_ADJ || new Set(ids).size !== ids.length || (!texto && !ids.length)) return manda(res, 400, { error: 'Datos no válidos' });
  const F = ids.map((i) => A.lee(i)); if (F.some((x) => !x || x.de !== 'dueno' || (x.usado && x.usado !== d.id))) return manda(res, 400, { error: 'Ese archivo ya no está. Adjúntalo de nuevo.' });
  const r = delDueno(d.id, texto, con, null, { adjuntos: F.map(A.paraMensaje) }); if (!r.choque) for (const i of ids) A.usa(i, d.id); return r.choque ? manda(res, 409, { error: 'Ese mensaje ya existe con otro texto' }) : manda(res, 200, { ok: true, repetido: Boolean(r.repetido), mensaje: r.mensaje });
}
// los adjuntos del chat (adjuntos.mjs). PUT /api/adjuntos sube uno en pedazos, igual que /api/subir; GET /api/adjuntos/<id>[?mini=1] lo entrega, con rangos para audio y video
async function adjuntos(req, res, u, ruta) {
  if (ruta === '/api/adjuntos') {
    if (req.method !== 'PUT') return manda(res, 405, { error: 'Solo PUT' }); const corta = (c, e) => manda(res, c, { error: e }, undefined, { Connection: 'close' });
    if (!/^application\/octet-stream\b/.test(req.headers['content-type'] ?? '')) return corta(415, 'Tipo no válido'); if (!origenOk(req)) return corta(403, 'Origen no permitido');
    const r = await AR.recibe(req, u, { de: 'dueno', vigente: () => vigente(req), transcribe, muyGrande: 'Pesa más de 25 MB. Para algo más grande usa «Subir archivo», en Hoy.' });
    return manda(res, r.codigo, r.cuerpo, undefined, req.complete ? {} : { Connection: 'close' });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return manda(res, 405, { error: 'Solo GET' }); const sitio = req.headers['sec-fetch-site']; if ((req.headers.origin && !origenOk(req)) || (sitio && !['same-origin', 'none'].includes(sitio))) return manda(res, 403, { error: 'Origen no permitido' });
  return AR.entrega(req, res, u, ruta.slice('/api/adjuntos/'.length), { SEGURO, manda });
}
// el panel de cada agente (paneles.mjs): GET lo trae con el estado de cada card; responder una card la anota y la deja como mensaje tuyo en el chat de ese agente
//   «masinfo» (Más info) también va al chat y se anota, pero la card sigue pendiente
const conOk = (c) => esCon(c) && agentes().some((a) => a.id === c);
async function panelDe(con) { const p = publicado(con); if (p) return conEstado(p, respuestas(con)); return con === CON ? conPedidos(delEstado(await lee()), respuestas(con)) : null; }
async function panel(req, res, u) {
  if (req.method !== 'GET') return manda(res, 405, { error: 'Solo GET' }); const con = u.searchParams.get('con') ?? CON; if (!conOk(con)) return manda(res, 400, { error: 'Datos no válidos' });
  if (u.searchParams.get('grabar') === '1') return manda(res, 200, { con, ...panelEjemplo() });   // modo Grabar: nunca lo real
  const p = await panelDe(con); return manda(res, 200, p ? { con, ...p, areas: p.areas.map((a) => ({ ...a, cards: a.cards.map((c) => ({ ...c, huella: huella(c) })) })) } : { con, areas: null });
}
async function responderCard(req, res) { const d = await recibe(req, res, ['con', 'card', 'decision', 'comentario', 'elige', 'huella', 'adjuntos', 'envio']); if (d) await unaVez(d, res, () => respondeUna(d, res)); }
async function respondeUna(d, res) {
  const { con, card, decision, comentario = '', elige = null } = d;
  if (!conOk(con) || typeof card !== 'string' || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(card) || !['dale', 'cambiar', 'despues', 'masinfo', 'descartar'].includes(decision) || typeof comentario !== 'string' || comentario.length > 600) return manda(res, 400, { error: 'Datos no válidos' });
  // con la respuesta puede venir un audio, subido antes por /api/adjuntos como cualquiera del chat
  const ids = d.adjuntos ?? []; if (!Array.isArray(ids) || ids.length > 1) return manda(res, 400, { error: 'Datos no válidos' });
  const F = ids.map((i) => A.lee(i)); if (F.some((y) => !y || y.de !== 'dueno' || y.clase !== 'audio' || y.usado)) return manda(res, 400, { error: 'Ese audio ya no está. Grábalo de nuevo' });
  const dicho = limpio(comentario); if (decision === 'cambiar' && !dicho && !F.length) return manda(res, 400, { error: 'Falta decir qué cambiamos' });
  const p = await panelDe(con), x = p && busca(p, card); if (!x) return manda(res, 400, { error: 'Esa card no está en el panel' });
  if (d.huella != null && d.huella !== huella(x.card)) return manda(res, 409, { error: 'Esa card cambió recién. Mírala de nuevo' });   // contestó otra cosa que lo que dice ahora: un Dale no puede valer para un texto que no vio
  let elegidas = '';
  if (elige != null) {
    const o = x.card.opciones ?? []; if (decision !== 'dale' || !Array.isArray(elige) || !elige.length || elige.length > o.length || elige.some((i) => !Number.isInteger(i) || i < 0 || i >= o.length) || new Set(elige).size !== elige.length || (x.card.modo !== 'varias' && elige.length > 1)) return manda(res, 400, { error: 'Opciones no válidas' });
    elegidas = [...elige].sort((a, b) => a - b).map((i) => `${i + 1}. ${o[i]}`).join(' · ');
  }
  const etiqueta = `${x.area.titulo} · ${x.card.titulo.replace(/\s+/g, ' ')}`.slice(0, 400), dice = elegidas ? `Elige: ${elegidas}` : decision === 'cambiar' ? `Cambiar: ${dicho || 'te lo digo en el audio'}` : decision === 'masinfo' ? MASINFO : decision === 'descartar' ? `Descartar: ${x.card.titulo.replace(/\s+/g, ' ')}` : DECISION[decision], extra = [decision !== 'cambiar' && dicho && `comentario: ${dicho.replace(/\s+/g, ' ')}`, F.length && (decision !== 'cambiar' || dicho) && 'con un audio'].filter(Boolean), nota = extra.length ? ` (${extra.join('; ')})` : '';   // el comentario va al final; sin él, el mensaje es el de siempre
  const texto = `📋 ${etiqueta} → ${dice}${nota}`.slice(0, MAX * 2), r = delDueno(d.envio ?? crypto.randomUUID(), texto, con, { id: card, area: x.area.id, etiqueta }, { adjuntos: F.map(A.paraMensaje) }); if (!r.mensaje) return manda(res, 500, { error: 'No se pudo anotar' }); for (const y of F) A.usa(y.id, r.mensaje.id);
  const cuando = sello(), coment = elegidas ? `Elige: ${elegidas}${nota}` : [dicho, F.length && '[con un audio en el chat]'].filter(Boolean).join(' ');
  anota({ cuando, con, card, area: x.area.id, huella: huella(x.card), decision, comentario: coment, mensaje: r.mensaje.id, ...(d.envio ? { envio: d.envio } : {}) });
  if (con === CON && decision !== 'masinfo') {   // el de la marca además en decisiones.jsonl (menos «Más info», que no decide nada), como /api/decidir: hay una escucha sobre ese archivo
    fs.mkdirSync(path.dirname(RUTAS.decisiones), { recursive: true }); fs.appendFileSync(RUTAS.decisiones, `${JSON.stringify({ cuando, id: card, que: `${x.card.origen ?? x.area.titulo}: ${x.card.titulo}`, decision, comentario: coment.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim() })}\n`, { mode: 0o600 }); cache = null;
  }
  return manda(res, 200, { ok: true, mensaje: r.mensaje });
}
// el color de la ficha de un agente: uno de los 8 de la paleta, o null para sacarlo
async function colorAgente(req, res) {
  const d = await recibe(req, res, ['con', 'color']); if (!d) return;
  if (!conOk(d.con) || !(d.color === null || COLORES.includes(d.color))) return manda(res, 400, { error: 'Datos no válidos' });
  pintaAgente(d.con, d.color); return manda(res, 200, { ok: true, con: d.con, color: d.color });
}
const FORM = { 'Content-Security-Policy': SEGURO['Content-Security-Policy'].replace("form-action 'none'", "form-action 'self'"), 'X-Robots-Tag': 'noindex, nofollow' };
const LIBRES = new Set(['/candado.css', '/candado.js', '/fuentes/Nunito.ttf', '/fuentes/Silkscreen-Regular.ttf']);
// Lo que llega de internet. Devuelve true si ya respondió; false si hay sesión y puede seguir.
async function puerta(req, res, ruta) {
  const ip = ipDe(req), ap = aparatoDe(req), html = 'text/html; charset=utf-8', irse = (a, galleta) => { manda(res, 303, '', html, { Location: a, ...(galleta ? { 'Set-Cookie': galleta } : {}), ...FORM }); return true; };
  if (LIBRES.has(ruta) && req.method === 'GET') return false;
  const s = sesion(req);
  if (req.method === 'POST' && ['/entrar', '/crear-clave', '/salir'].includes(ruta)) {
    if (req.headers.origin !== `https://${PUBLICO}` || !/^application\/x-www-form-urlencoded\b/.test(req.headers['content-type'] ?? '')) return manda(res, 403, 'No', 'text/plain; charset=utf-8'), true;
    if (ruta === '/salir') return irse('/entrar', s ? cierra(s) : null);
    const pag = ruta === '/entrar' ? pEntrar : pCrear, muchos = (corto) => (manda(res, 429, pag(corto ? 'Hay muchos intentos a la vez. Prueba de nuevo en unos segundos.' : 'Muchos intentos. Espera 15 minutos.'), html, { ...FORM, 'Retry-After': corto ? '5' : '900' }), true); if (frenado(ip, ap)) return muchos(false);
    const q = new URLSearchParams(await cuerpo(req));
    if (ruta === '/entrar') { const g = await entra(q.get('clave'), ip, ap); return g.frenado ? muchos(g.corto) : g.galleta ? irse('/', g.galleta) : (manda(res, 401, pEntrar('Esa clave no es. Prueba de nuevo.'), html, FORM), true); }
    const c = await crea(q.get('token'), q.get('clave'), q.get('otra'), ip); return c.frenado ? muchos(c.corto) : c.galleta ? irse('/', c.galleta) : (manda(res, 400, pCrear(c.error), html, FORM), true);
  }
  if (req.method === 'GET' && ruta === '/entrar') return s ? irse('/') : (manda(res, 200, pEntrar(), html, FORM), true);
  if (req.method === 'GET' && ruta === '/crear-clave') return manda(res, 200, pCrear(), html, FORM), true;
  if (s) return false;
  if (ruta.startsWith('/api/')) return manda(res, 401, { error: 'Falta la clave' }), true;
  return irse('/entrar');
}
// Videos para mirar enteros (un reel en calidad final, por ejemplo). Solo lo que se deja a mano en <OFICINA_DATOS>/para-ver, con nombre simple y .mp4.
// Se entrega por pedazos (Range), que es como lo pide el iPhone. No sale del computador: lo sirve este servidor, detrás de la clave.
const VER = path.join(DATOS, 'para-ver');
function ver(req, res, ruta) {
  const no = () => manda(res, 404, 'No está', 'text/plain; charset=utf-8'), n = ruta.slice(5);
  if (!/^[a-z0-9][a-z0-9-]{0,80}\.mp4$/.test(n)) return no();
  const f = path.join(VER, n); let st; try { st = fs.statSync(f); } catch { return no(); } if (!st.isFile() || st.size < 1) return no();
  const total = st.size, m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? ''); let a = 0, b = total - 1, codigo = 200;
  if (m && (m[1] || m[2])) {
    if (m[1]) { a = Number(m[1]); if (m[2]) b = Math.min(Number(m[2]), total - 1); } else a = Math.max(0, total - Number(m[2]));
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a > b || a >= total) { res.writeHead(416, { 'Content-Range': `bytes */${total}`, ...SEGURO }); return res.end(); }
    codigo = 206;
  }
  res.writeHead(codigo, { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': b - a + 1, 'Cache-Control': 'private, max-age=600', ...SEGURO, 'Content-Security-Policy': "default-src 'none'; media-src 'self'; frame-ancestors 'none'", ...(codigo === 206 ? { 'Content-Range': `bytes ${a}-${b}/${total}` } : {}) });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(f, { start: a, end: b }).on('error', () => res.destroy()).pipe(res);
}
const MIOS = new Set(NUBE ? [] : [`${HOST}:${PUERTO}`, `localhost:${PUERTO}`]);
if (NUBE) prepara();   // revisa los ajustes y las cuentas; si la oficina quedaría abierta o sin disco propio, termina acá
const servidor = http.createServer(async (req, res) => {
  try {
    if (NUBE) {   // en la nube nadie es «este computador»: se atiende solo al nombre público, por HTTPS y como oficina de equipo
      if (req.url === '/salud') { const bien = MANTENCION || modo() === 'equipo'; return req.method === 'GET' || req.method === 'HEAD' ? manda(res, bien ? 200 : 503, bien ? 'bien' : 'mal', 'text/plain; charset=utf-8') : manda(res, 405, { error: 'No' }); }   // la revisión de Railway: llega con otro nombre y sin sesión, y no dice nada más que esto
    }
    if (MANTENCION) return manda(res, 503, 'La oficina está en mantención. Vuelve en un rato.', 'text/plain; charset=utf-8', { 'Retry-After': '300' });
    if (NUBE) {
      if (req.headers.host !== PUBLICO) return manda(res, 403, { error: 'No' }); if (req.headers['x-forwarded-proto'] !== 'https') return manda(res, 403, { error: 'Solo por HTTPS' });
      if (modo() !== 'equipo') return manda(res, 503, { error: ROTO }, undefined, { 'Retry-After': '60' });   // también si las carpetas desaparecen con la oficina andando: nunca pasa a ser de una persona
    }
    const deRed = NUBE || Boolean(req.headers['cf-connecting-ip'] || req.headers['cf-ray'] || req.headers['x-forwarded-for']); req.publico = Boolean(PUBLICO) && req.headers.host === PUBLICO;
    if (req.publico !== deRed || (!req.publico && !MIOS.has(req.headers.host ?? ''))) return manda(res, 403, { error: 'No' });   // corta páginas ajenas que apunten a este puerto
    let u; try { u = new URL(req.url, `http://${HOST}`); } catch { return manda(res, 400, { error: 'No' }); }   // «//» y parecidas no son una dirección
    const ruta = decodeURIComponent(u.pathname);
    // la oficina de equipo tiene su propia puerta y su propia lista de rutas: nadie entra sin identificarse, tampoco desde este computador
    if (modo() === 'roto') return manda(res, 503, { error: ROTO }, undefined, { 'Retry-After': '60' });   // sin cuentas legibles, la oficina de equipo no se abre como si fuera de una sola persona
    if (esEquipo()) { if (req.publico) { res.setHeader('Strict-Transport-Security', 'max-age=31536000'); res.setHeader('X-Robots-Tag', 'noindex, nofollow'); } return await rutasEquipo(req, res, { manda, cuerpo, SEGURO, PUB, TIPO, u, ruta, transcribe }); }
    if (req.publico) { res.setHeader('Strict-Transport-Security', 'max-age=31536000'); res.setHeader('X-Robots-Tag', 'noindex, nofollow'); if (req.headers['x-forwarded-proto'] && req.headers['x-forwarded-proto'] !== 'https') return manda(res, 403, { error: 'Solo por HTTPS' }); if (await puerta(req, res, ruta)) return; }
    if (ruta === '/api/estado' && req.method === 'GET') { const e = await lee(); return manda(res, 200, u.searchParams.get('grabar') === '1' ? tapado(e) : e); }
    if (ruta === '/api/decidir') return req.method === 'POST' ? await decidir(req, res) : manda(res, 405, { error: 'Solo POST' });
    if (ruta === '/api/mensajes') return await mensajes(req, res, u);
    if (ruta === '/api/panel') return await panel(req, res, u);   // el panel del agente elegido; la puerta ya pidió la clave
    if (ruta === '/api/panel/responder') return req.method === 'POST' ? await responderCard(req, res) : manda(res, 405, { error: 'Solo POST' });
    if (ruta === '/api/adjuntos' || ruta.startsWith('/api/adjuntos/')) return await adjuntos(req, res, u, ruta);   // los archivos del chat; la puerta ya pidió la clave
    if (ruta === '/api/agenda' || ruta.startsWith('/api/agenda/')) return await agenda(req, res, u, ruta, { manda, recibe });   // la agenda: solo lee los eventos y guarda las notas del día; la puerta ya pidió la clave
    if (ruta === '/api/metas') return req.method === 'GET' ? manda(res, 200, u.searchParams.get('grabar') === '1' ? metasEjemplo() : (leeMetas() ?? { sprint: null, metas: null })) : manda(res, 405, { error: 'Solo GET' });   // las metas de arriba ({ sprint, metas }); solo lee (las escribe el agente con chat.mjs meta); la puerta ya pidió la clave
    if (ruta === '/api/agentes/color') return req.method === 'POST' ? await colorAgente(req, res) : manda(res, 405, { error: 'Solo POST' });   // el color de su ficha (colores.json)
    if (ruta === '/api/agentes') return req.method === 'GET' ? manda(res, 200, { agentes: u.searchParams.get('grabar') === '1' ? [] : deAgentes({ anota: true }), equipoInterno: ajustes().equipoInterno }) : manda(res, 405, { error: 'Solo GET' });   // con quién se puede hablar y quién está escuchando
    if (ruta === '/api/avatar' || ruta === '/api/estados') return await rutaEstados(req, res, u, ruta, { manda, recibe, reunionAhora: () => reunionAhoraDe({ getEventos, medianoche, fechaLocal, sumarDias }) });   // estados.mjs: dónde está cada uno; la puerta ya pidió la clave
    if (ruta === '/api/sala') return await enLinea(req, res, u, ruta, { manda, recibe });   // enlinea.mjs; la puerta ya pidió la clave
    if (ruta.startsWith('/api/llamada/')) return await llamada(req, res, u, ruta, { manda, recibe, origenOk, leeEstado: lee, vigente });   // la puerta ya pidió la clave, como en /api/mensajes
    if (ruta === '/api/subir') {   // un pedazo de archivo; mismo control de origen que el resto, y la puerta ya pidió la clave
      if (req.method === 'GET') { const id = u.searchParams.get('id') ?? ''; return /^[0-9a-f]{32}$/.test(id) ? manda(res, 200, { desde: desdeDe(id) }) : manda(res, 400, { error: 'Datos no válidos' }); }   // después de un corte: desde dónde sigo
      if (req.method !== 'PUT') return manda(res, 405, { error: 'Solo PUT' }); if (!/^application\/octet-stream\b/.test(req.headers['content-type'] ?? '')) return manda(res, 415, { error: 'Tipo no válido' });
      if (!origenOk(req)) return manda(res, 403, { error: 'Origen no permitido' });
      if (u.searchParams.has('envio')) { const r = await EN.sube(req, u, () => vigente(req)); return manda(res, r.codigo, r.cuerpo, undefined, req.complete ? {} : { Connection: 'close' }); }   // parte de un envío con instrucciones (envios.mjs)
      const x = await destino(u, lee); if (x.error) return manda(res, 400, { error: x.error }, undefined, { Connection: 'close' });   // la subida dice para qué pieza es
      const r = await subir(req, u, x.extra, () => vigente(req)); return manda(res, r.codigo, r.cuerpo, undefined, req.complete ? {} : { Connection: 'close' });
    }
    if (ruta === '/api/envio') {   // el envío: GET, los pendientes de ese aparato; POST, su borrador, «Enviar» o «Borrar»
      if (req.method === 'GET') return manda(res, 200, { envios: EN.pendientes(u.searchParams.get('aparato')) }); if (req.method !== 'POST') return manda(res, 405, { error: 'Solo GET o POST' });
      const d = await recibe(req, res, ['id', 'aparato', 'archivos', 'texto', 'audio', 'pieza', 'enviar', 'cancela'], 65536); if (!d) return; const r = d.cancela === true ? EN.cancela(d) : await EN.anota(d, (p, t) => destinoDe(p, t, lee)); return manda(res, r.codigo, r.cuerpo);
    }
    if (ruta === '/api/pieza' || ruta === '/api/pieza/medio' || ruta === '/api/recibidos') return await rutaPiezas(req, res, u, ruta, { lee, manda, SEGURO, MIOS });   // la pieza de cada tarjeta y sus archivos: piezas.mjs; la puerta ya pidió la clave
    if (ruta === '/api/pieza/lamina') return await rutaLamina(req, res, u, { lee, manda, sirve, SEGURO, MIOS });   // las láminas de un carrusel: carruseles.mjs; la puerta ya pidió la clave
    if (req.method !== 'GET' && req.method !== 'HEAD') return manda(res, 405, { error: 'No' });
    if (ruta.startsWith('/ver/')) return ver(req, res, ruta);   // un video para mirar entero; la puerta ya pidió la clave
    const f = path.normalize(path.join(PUB, ruta === '/' ? 'index.html' : ruta)), t = TIPO[path.extname(f)]; if (!f.startsWith(PUB + path.sep) || !t || !fs.existsSync(f)) return manda(res, 404, 'No está', 'text/plain; charset=utf-8');
    return manda(res, 200, fs.readFileSync(f), t, { 'Cache-Control': /\.(png|ttf|jpg)$/.test(f) ? 'private, max-age=3600' : 'private, no-cache' });
  } catch (e) { if (e instanceof URIError || e.codigo) return res.headersSent || manda(res, e.codigo ?? 400, { error: 'No' }); console.error(new Date().toISOString(), e); if (!res.headersSent) manda(res, 500, { error: 'Algo falló al leer' }); }
});
if (NUBE) apagaLimpio(servidor);
servidor.listen(PUERTO, HOST, () => { if (!NUBE && !esEquipo()) { A.barre(); A.retoma(transcribe); EN.vigila(); } console.log(`Mi oficina${MANTENCION ? ' (en mantención)' : esEquipo() ? ' (de equipo)' : ''} en http://${HOST}:${PUERTO} · PID ${process.pid}`); });
// Solo para las pruebas (OFICINA_PRUEBA_ATADA): la oficina se apaga cuando termina quien la prendió (se le cierra la entrada), así no quedan oficinas de prueba corriendo solas.
if (process.env.OFICINA_PRUEBA_ATADA) { const chao = () => process.exit(0); process.stdin.on('end', chao); process.stdin.on('close', chao); process.stdin.on('error', chao); process.stdin.resume(); }
