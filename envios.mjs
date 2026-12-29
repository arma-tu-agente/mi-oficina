// Un envío: uno o varios archivos que subes juntos, con lo que quieres que se haga con ellos.
//   in/oficina/.envios/<id>.json   { id, aparato, cuando, archivos: [{ id, nombre, total, listo? }], texto, audio, pieza, extra, enviado, hecho? }
// Los bytes suben apenas elige el archivo, por /api/subir?envio=<id>; el envío se cierra cuando pasaron las dos cosas, en cualquier orden: tocó «Enviar» y llegaron todos los archivos.
// Al cerrarse, y una sola vez: una línea por archivo en llegaron.jsonl, con las instrucciones, y UN mensaje suyo en el chat, que el agente recibe en su escucha.
// Y si se le olvida «Enviar» (cierra el teléfono), el servidor lo entrega solo: pasados PLAZO sin que toque el panel ni suba nada, sale lo que ya llegó, con lo que haya de instrucciones.
// Lo que diga después va en un segundo mensaje ligado a los mismos archivos: en llegaron.jsonl, una línea con «complementa» (sus rutas) y sin «archivo», para no contarlos dos veces.
// Nada se borra solo: lo que quedó a medias o sin «Enviar» se le muestra al volver, en el mismo aparato.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { DIR as SUBIDAS, PARTES, TOPE, sirveExt, recibe, completa, desdeDe, nombreDe } from './subidas.mjs'; import * as A from './adjuntos.mjs'; import { delDueno, limpio, sello, dormir, CON } from './mensajes.mjs';
export const CARPETA = path.join(SUBIDAS, '.envios'), LLEGARON = path.join(SUBIDAS, 'llegaron.jsonl'), MAX_ARCHIVOS = 20, MAX_TEXTO = 500, IDEA = 'idea-nueva';
const HEX = /^[0-9a-f]{32}$/, ESPERA = Number(process.env.OFICINA_ESPERA_TXT ?? 20000), DIA = 864e5, PLAZO = Number(process.env.OFICINA_PLAZO_ENVIAR) || 5 * 60000, VIDEO = /\.(mov|mp4|m4v|webm)$/i, SONIDO = /\.(m4a|mp3|wav|ogg)$/i, FOTO = /\.(jpe?g|png|heic|webp)$/i;
const ficha = (id) => path.join(CARPETA, `${id}.json`), lee = (id) => { if (!HEX.test(id ?? '')) return null; try { const e = JSON.parse(fs.readFileSync(ficha(id), 'utf8')); return e.id === id && Array.isArray(e.archivos) ? e : null; } catch { return null; } };
function guarda(e) { fs.mkdirSync(CARPETA, { recursive: true, mode: 0o700 }); const t = `${ficha(e.id)}.${process.pid}.tmp`; fs.writeFileSync(t, JSON.stringify(e), { mode: 0o600 }); fs.renameSync(t, ficha(e.id)); return e; }
const mal = (codigo, error) => ({ codigo, cuerpo: { error } });
// en qué segundo empezó cada frase y de qué parte es (public/partes.js). null: no vienen. undefined: vienen mal
const MAX_PARTES = 80, seg = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 7200, texto1 = (s, n) => typeof s === 'string' && s.trim().length > 0 && s.length <= n && !/[\u0000-\u001f\u007f]/.test(s);
function marcas(P) {
  if (P == null) return null; if (!Array.isArray(P) || !P.length || P.length > MAX_PARTES) return undefined; const L = [];
  for (const p of P) { if (!p || typeof p !== 'object' || Object.keys(p).some((k) => !['parte', 'n', 'frase', 'desde', 'hasta', 'descartada'].includes(k)) || !(p.parte === null || texto1(p.parte, 40)) || !Number.isInteger(p.n) || p.n < 1 || p.n > 200 || !texto1(p.frase, 300) || !seg(p.desde) || !seg(p.hasta) || p.hasta < p.desde || !(p.descartada === undefined || p.descartada === true)) return undefined; L.push({ parte: p.parte, n: p.n, frase: p.frase, desde: p.desde, hasta: p.hasta, ...(p.descartada ? { descartada: true } : {}) }); }
  return L;
}
const claseDe = (n) => (VIDEO.test(n) ? 'video' : SONIDO.test(n) ? 'voz' : null);
const nuevo = (id, aparato) => ({ id, aparato, cuando: new Date().toISOString(), archivos: [], texto: '', audio: null, pieza: null, extra: null, enviado: false, toque: Date.now() });

// un pedazo que viene con «envio»: el archivo queda anotado desde el primero, así un corte no lo deja sin nombre
export async function sube(req, u, vigente = () => true) {
  const q = u.searchParams, id = q.get('envio'), a = { id: q.get('id') ?? '', nombre: path.basename(nombreDe(req, u).normalize('NFC')).slice(0, 200), total: Number(q.get('total')) }, aparato = q.get('aparato') ?? ''; if (!HEX.test(id) || !HEX.test(a.id) || !HEX.test(aparato)) return mal(400, 'Datos no válidos');
  if (!sirveExt(a.nombre)) return mal(415, 'Ese tipo de archivo no lo recibo'); let e = lee(id) ?? nuevo(id, aparato); if (e.aparato !== aparato) return mal(400, 'Datos no válidos'); if (e.cancelado) return mal(410, 'Ese envío se canceló');
  const y = e.archivos.find((x) => x.id === a.id); if (y?.listo) return { codigo: 200, cuerpo: { ok: true, listo: true, ...medidas(y.listo) } }; if (y && y.total !== a.total) return mal(400, 'Datos no válidos'); if (!y) { if (e.archivos.length >= MAX_ARCHIVOS || e.enviado) return mal(400, 'Datos no válidos'); if (!(a.total > 0 && a.total <= TOPE)) return mal(413, 'Pesa más de 1,2 GB'); e.archivos.push(a); guarda(e); }
  if (desdeDe(a.id) === a.total) return completa(a.id, a.nombre, a.total, (m) => anotaListo(id, a.id, m));   // llegó entero justo antes de que el servidor se reiniciara
  return recibe(req, u, a.nombre, (m) => anotaListo(id, a.id, m), vigente);
}
const medidas = ({ ancho, alto, segundos, mudo, bajo }) => ({ ancho, alto, segundos, ...(mudo ? { mudo } : {}), ...(bajo ? { bajo } : {}) });
function anotaListo(id, archivo, m) { const e = lee(id), x = e?.archivos.find((y) => y.id === archivo); if (!x) return; x.listo = m; x.en = Date.now(); guarda(e); cierra(id); }

// lo que escribe la página: con «enviar» queda cerrado para ella; sin él, es el borrador. destino(id, tipo) → { extra } | { error }: para qué pieza es (piezas.mjs)
export async function anota(d, destino) {
  const { id, aparato, archivos, texto = '', audio = null, pieza = null, enviar = false } = d;
  if (!HEX.test(id ?? '') || !HEX.test(aparato ?? '') || typeof texto !== 'string' || texto.length > MAX_TEXTO || !Array.isArray(archivos) || !archivos.length || archivos.length > MAX_ARCHIVOS || (pieza != null && typeof pieza !== 'string') || typeof enviar !== 'boolean') return mal(400, 'Datos no válidos');
  const L = archivos.map((x) => ({ id: x?.id, nombre: path.basename(String(x?.nombre ?? '').normalize('NFC')).slice(0, 200), total: x?.total, partes: marcas(x?.partes) })); if (L.some((x) => x.partes === undefined || (x.partes && !claseDe(x.nombre)) || !HEX.test(x.id ?? '') || !sirveExt(x.nombre) || !Number.isSafeInteger(x.total) || x.total < 1 || x.total > TOPE) || new Set(L.map((x) => x.id)).size !== L.length) return mal(400, 'Datos no válidos');
  let extra = null; if (pieza && pieza !== IDEA) { const T = [...new Set(L.map((x) => claseDe(x.nombre)).filter(Boolean))]; extra = {}; for (const t of T.length ? T : ['video']) { const r = await destino(pieza, t); if (r.error) return mal(400, r.error); extra[t] = r.extra; } }
  const x = audio == null ? null : A.lee(audio); if (audio != null && (!x || x.de !== 'dueno' || x.clase !== 'audio' || (x.usado && x.usado !== `envio:${id}`))) return mal(400, 'Ese audio ya no está. Grábalo de nuevo');
  const e = lee(id) ?? nuevo(id, aparato); if (e.aparato !== aparato || e.cancelado) return mal(400, 'Datos no válidos'); if (e.enviado) return { codigo: 200, cuerpo: { ok: true, enviado: true } };   // el mismo «Enviar» dos veces: un reintento
  for (const v of e.archivos) if (!L.some((y) => y.id === v.id) && !v.entregado) bota(v); e.archivos = L.map((y) => { const { listo, en, entregado, partes } = e.archivos.find((v) => v.id === y.id) ?? {}, P = y.partes ?? partes; delete y.partes; return { ...y, ...(P ? { partes: P } : {}), ...(listo ? { listo, en, entregado } : {}) }; });
  Object.assign(e, { texto: limpio(texto), audio, pieza, extra, enviado: enviar, toque: Date.now(), ...(enviar ? { cuandoEnvio: new Date().toISOString() } : {}) }); if (x) A.usa(audio, `envio:${id}`); guarda(e); if (enviar) cierra(id); return { codigo: 200, cuerpo: { ok: true, enviado: enviar } };
}
// «Borrar»: se borra lo que había subido de ese envío y nada más. Lo ya enviado no se cancela.
function bota(a) { if (!HEX.test(a.id)) return; fs.rmSync(path.join(PARTES, a.id), { force: true }); const f = a.listo?.archivo; if (f && path.resolve(f).startsWith(SUBIDAS + path.sep)) fs.rmSync(f, { force: true }); }
export function cancela({ id, aparato }) { const e = lee(id); if (!e || e.aparato !== aparato) return mal(404, 'Ese envío ya no está'); if (e.enviado) return mal(409, 'Ya lo enviaste'); const ya = e.archivos.some((x) => x.entregado); e.archivos.filter((x) => !x.entregado).forEach(bota); guarda({ ...nuevo(id, aparato), cancelado: true }); return { codigo: 200, cuerpo: { ok: true, entregado: ya } }; }   // lo que el agente ya recibió no se le quita
const todoEntregado = (e) => e.archivos.every((x) => x.entregado);
// los que quedaron pendientes en ese aparato: lo que falta por subir y desde dónde
export function pendientes(aparato) {
  if (!HEX.test(aparato ?? '')) return []; return todos().filter((e) => e.aparato === aparato && !e.hecho && !e.cancelado && e.archivos.length && !(todoEntregado(e) && Date.now() - e.toque > DIA)).map((e) => ({ id: e.id, enviado: e.enviado, entregado: todoEntregado(e), texto: e.texto, pieza: e.pieza, audio: e.audio && A.lee(e.audio) ? A.paraMensaje(A.lee(e.audio)) : null, archivos: e.archivos.map((x) => ({ id: x.id, nombre: x.nombre, total: x.total, desde: x.listo ? x.total : desdeDe(x.id), listo: !!x.listo })) }));
}
function todos() { let L = []; try { L = fs.readdirSync(CARPETA); } catch {} return L.filter((n) => /^[0-9a-f]{32}\.json$/.test(n)).map((n) => lee(n.slice(0, 32))).filter(Boolean); }

// ---------- cerrar
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, uno = (x) => { const n = x.nombre, s = x.listo?.segundos ? ` de ${mmss(x.listo.segundos)}` : ''; return VIDEO.test(n) ? `un video${s}` : SONIDO.test(n) ? `un audio${s}` : FOTO.test(n) ? 'una foto' : 'un PDF'; };
const queSon = (L) => { const C = [[VIDEO, 'video', 'videos'], [SONIDO, 'audio', 'audios'], [FOTO, 'foto', 'fotos'], [/\.pdf$/i, 'PDF', 'PDF']].map(([rx, a, b]) => [L.filter((x) => rx.test(x.nombre)).length, a, b]).filter(([n]) => n); return L.length === 1 ? uno(L[0]) : C.length === 1 ? `${C[0][0]} ${C[0][2]}` : `${L.length} archivos (${C.map(([n, a, b]) => `${n} ${n === 1 ? a : b}`).join(', ')})`; };
const paraQue = (e) => { const x = Object.values(e.extra ?? {})[0]; return e.pieza === IDEA ? ', para una idea nueva' : x ? `, para «${String(x.que ?? '').replace(/^[^:]*(?::\d\d)?: /, '')}»` : ''; }, pide = (e) => (e.texto ? `: ${e.texto}` : e.audio ? ': las instrucciones van en el audio' : '');
// L: los que van en este mensaje. El que sale solo lo dice: «sin instrucciones todavía», o que falta su «Enviar»
export function frase(e, L = e.archivos) {
  const faltan = e.archivos.filter((x) => !x.listo).length, falta = faltan ? `Falta que ${faltan === 1 ? 'termine de subir otro' : `terminen de subir otros ${faltan}`}` : '', nota = [!e.enviado && pide(e) && 'Todavía no toca «Enviar»: puede agregar algo', falta].filter(Boolean).join('. ');
  const M = L.filter((x) => x.listo?.mudo), sinSonido = !M.length ? '' : L.length === 1 ? `\n🔇 Llegó sin sonido: no se escucha nada.${e.extra ? ' Hay que grabarlo de nuevo.' : ''}` : `\n🔇 Sin sonido: ${M.map((x) => x.nombre).join(', ')}.`;
  const B = L.filter((x) => x.listo?.bajo), bajito = !B.length ? '' : L.length === 1 ? '\n🔉 Llegó muy bajito: hay que subirle el volumen antes de usarlo.' : `\n🔉 Muy bajito: ${B.map((x) => x.nombre).join(', ')}.`;
  const N = [...new Set(L.flatMap((x) => x.partes ?? []).filter((p) => p.parte && !p.descartada).map((p) => p.parte))], trae = N.length ? `\n🎬 Trae: ${N.join(', ')}.` : '';
  return `📤 Subiste ${queSon(L)}${paraQue(e)}${pide(e) || (e.enviado ? ', sin instrucciones' : ', sin instrucciones todavía')}${trae}${sinSonido}${bajito}${nota ? `\n(${nota}.)` : ''}`;
}
const dicho = (e) => JSON.stringify([e.texto, e.audio, e.pieza]), NADA = JSON.stringify(['', null, null]), sellado = (id, parte) => { const x = crypto.createHash('sha256').update(`${id}:${parte}`).digest('hex'); return `${x.slice(0, 8)}-${x.slice(8, 12)}-4${x.slice(13, 16)}-a${x.slice(17, 20)}-${x.slice(20, 32)}`; };
// Entrega lo que ya llegó y falta por avisar. Todo de una vez, sin esperas al medio. El orden es líneas, mensaje y ficha: si el servidor se cae entre medio, la vuelta mira qué líneas faltan
// y repite el mensaje con el mismo id, que no se escribe dos veces.
function entrega(e) {
  const L = e.archivos.filter((x) => x.listo && !x.entregado), antes = e.archivos.filter((x) => x.entregado), nuevoDicho = dicho(e) !== (e.dicho ?? NADA), a = e.audio && A.lee(e.audio), tr = a?.transcripcion?.estado, ahora = new Date().toISOString(), hay = lineas().filter((l) => l.envio === e.id);
  const I = e.audio || e.texto || e.pieza ? { audio: a ? A.rutaDe(a) : null, transcripcion: tr === 'lista' ? A.textoDe(a.id) : null, ...(a && tr !== 'lista' ? { transcripcionEn: A.rutaDe(a).replace(/\.[^.]+$/, '.txt') } : {}), texto: e.texto || null, tarea: e.pieza } : null, N = [];
  for (const x of L) if (!hay.some((l) => l.archivo === x.listo.archivo)) N.push({ cuando: ahora, ...x.listo, ...(e.extra?.[claseDe(x.nombre)] ?? {}), ...(x.partes ? { partes: x.partes } : {}), envio: e.id, ...(I ? { instrucciones: I } : {}), ...(e.enviado ? {} : { sinEnviar: true }) });
  const complementa = antes.length > 0 && nuevoDicho && I;
  if (complementa) for (const c of new Set(antes.map((x) => claseDe(x.nombre)))) { const R = antes.filter((x) => claseDe(x.nombre) === c).map((x) => x.listo.archivo); if (!hay.some((l) => l.complementa?.join() === R.join() && l.dicho === dicho(e))) N.push({ cuando: ahora, complementa: R, dicho: dicho(e), ...(e.extra?.[c] ?? {}), envio: e.id, instrucciones: I }); }
  if (N.length) fs.appendFileSync(LLEGARON, `${N.map((x) => JSON.stringify(x)).join('\n')}\n`, { mode: 0o600 });
  const texto = L.length ? `${frase(e, L)}${complementa ? '\n(Vale también para lo que ya te había llegado.)' : ''}` : complementa ? `📎 Instrucciones para ${queSon(antes)} que ya había llegado${antes.length > 1 ? 'n' : ''}${paraQue(e)}${pide(e)}` : null;
  if (texto) delDueno(sellado(e.id, `${L.map((x) => x.id).join()}|${dicho(e)}`), texto, CON, null, a && (L.length && !antes.length || JSON.parse(e.dicho ?? NADA)[1] !== e.audio) ? { adjuntos: [A.paraMensaje(a)], envio: e.id } : { envio: e.id });
  for (const x of L) x.entregado = true; e.dicho = dicho(e); if (e.enviado && todoEntregado(e)) e.hecho = ahora; guarda(e);
}
const cerrando = new Set();
export async function cierra(id) {
  if (cerrando.has(id)) return; cerrando.add(id);
  try {
    const falta = () => { const e = lee(id); return !e?.enviado || e.hecho || e.archivos.some((x) => !x.listo) ? null : e; }; let e = falta(); if (!e) return;
    for (const t = Date.now(); e.audio && A.lee(e.audio)?.transcripcion?.estado === 'en curso' && Date.now() - t < ESPERA;) await dormir(400);   // casi siempre ya está: se transcribe mientras sube el video. Si demora, el agente la recibe igual en su escucha
    e = falta(); if (e) entrega(e);
  } catch (x) { console.error(new Date().toISOString(), 'envío', id, x); } finally { cerrando.delete(id); }
}
// lo último que pasó con un envío: tocó el panel, terminó un archivo o llegó un pedazo de otro
const ultimo = (e) => Math.max(e.toque || Date.parse(e.cuando) || 0, ...e.archivos.map((x) => { if (x.listo) return x.en ?? 0; try { return fs.statSync(path.join(PARTES, x.id)).mtimeMs; } catch { return 0; } }));
export function revisa() { for (const e of todos()) if (!e.hecho && !e.cancelado && !cerrando.has(e.id) && e.archivos.some((x) => x.listo && !x.entregado) && Date.now() - ultimo(e) >= PLAZO) try { entrega(e); } catch (x) { console.error(new Date().toISOString(), 'envío', e.id, x); } }
// el reloj vive en el disco (la ficha), no en la memoria: un reinicio no lo pierde
export function vigila() { retoma(); setInterval(revisa, Math.min(20000, PLAZO / 4)).unref(); }
const lineas = () => { try { return fs.readFileSync(LLEGARON, 'utf8').split('\n').map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch { return []; } };
// los archivos de un envío, para la escucha del agente (chat.mjs)
export function deEnvio(id) { const T = lineas().filter((l) => l.envio === id); return T.filter((l) => l.archivo).map((l) => { const c = T.findLast((x) => x.complementa?.includes(l.archivo)); return c ? { ...l, ...c, archivo: l.archivo } : l; }); }   // lo que dijo después manda
// al partir el servidor: cierra lo que quedó listo sin cerrar y bota las fichas ya cerradas de hace más de un día (no los archivos)
export function retoma() { for (const e of todos()) { if ((e.hecho || e.cancelado) ? Date.now() - Date.parse(e.hecho ?? e.cuando) > DIA : todoEntregado(e) && e.archivos.length && Date.now() - ultimo(e) > 7 * DIA) fs.rmSync(ficha(e.id), { force: true }); else if (e.enviado && !e.hecho) cierra(e.id); } revisa(); }
