// El panel de cada agente: la columna izquierda de la pestaña Agente. Lo arma la sesión del agente, no la oficina.
//   paneles/<id>.json         lo que publicó el agente con «node chat.mjs panel --agente <id>» (modo 600; solo el agente lo reescribe)
//   paneles/respuestas.jsonl  lo que el dueño contestó en cada card: una línea por respuesta, solo se agregan (la oficina nunca toca el panel del agente)
// Forma: { areas: [{ id, titulo, cards: [{ id, titulo, detalle?, pregunta?, opciones?: ["…"], modo?: 'una' | 'varias', formato?, tuParte?, cuando?, siDale?, resumen? }] }] }   (los cinco últimos: cards-info.mjs)
// El agente de la marca, si no publicó el suyo, tiene uno armado solo desde lo que espera su sí (delEstado).
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { DIR, CON, limpio, sello } from './mensajes.mjs'; import { filtra, RUTAS } from './datos.mjs'; import { CAMPOS, escritas, busca as escrita } from './cards-info.mjs';
export const PANELES = path.join(DIR, 'paneles'), RESPUESTAS = path.join(PANELES, 'respuestas.jsonl');
export const TOPE = { areas: 12, cards: 30, opciones: 6, area: 60, titulo: 300, detalle: 600, pregunta: 300, opcion: 300, bytes: 262144 };
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/, DESPUES = 3 * 36e5;
export const DECISION = { dale: 'Dale', cambiar: 'Cambiar', despues: 'Después', masinfo: 'Más info', descartar: 'Descartar' };
// «Más info» no contesta la card: se anota, la card sigue pendiente y muestra «Pediste más info» hasta que el agente cambie su texto (o el dueño conteste otra cosa)
export const MASINFO = 'Más info: cuéntame más antes de decidir';

// ---------- validar lo que manda el agente: o pasa entero o no se guarda nada
export function valida(crudo, con) {
  const mal = (t) => ({ error: t }); let d;
  try { d = JSON.parse(crudo); } catch { return mal('No es JSON válido.'); }
  if (!d || typeof d !== 'object' || Array.isArray(d) || Object.keys(d).some((k) => k !== 'areas') || !Array.isArray(d.areas)) return mal('Tiene que ser { "areas": [ … ] } y nada más.');
  if (d.areas.length > TOPE.areas) return mal(`Son ${d.areas.length} áreas: el tope es ${TOPE.areas}.`);
  const texto = (v, tope, donde, opcional) => {
    if (v == null && opcional) return { v: '' }; if (typeof v !== 'string') return { e: `${donde}: tiene que ser texto.` };
    const t = limpio(v).replace(/\n{3,}/g, '\n\n'); if (!t && !opcional) return { e: `${donde}: está vacío.` }; if (t.length > tope) return { e: `${donde}: ${t.length} caracteres, el tope es ${tope}.` };
    if (filtra(t) !== t) return { e: `${donde}: trae un correo, un teléfono, un RUT o un enlace, y eso no va en pantalla.` };
    if (con === CON && /(?<!\p{L})gratis(?!\p{L})/iu.test(t)) return { e: `${donde}: en la marca se dice «sin costo».` };
    return { v: t };
  };
  const areas = [], ids = new Set(), aIds = new Set();
  for (const [i, a] of d.areas.entries()) {
    const da = `Área ${i + 1}`; if (!a || typeof a !== 'object' || Array.isArray(a)) return mal(`${da}: tiene que ser un objeto.`);
    const sobra = Object.keys(a).find((k) => !['id', 'titulo', 'cards', 'turno'].includes(k)); if (sobra) return mal(`${da}: no conozco el campo «${sobra}».`);
    if (typeof a.id !== 'string' || !ID.test(a.id)) return mal(`${da}: el id va en minúsculas, números o guiones (hasta 40).`); if (aIds.has(a.id)) return mal(`${da}: el id «${a.id}» está repetido.`); aIds.add(a.id);
    const t = texto(a.titulo, TOPE.area, `${da} (${a.id}), título`); if (t.e) return mal(t.e);
    if (a.turno != null && typeof a.turno !== 'boolean') return mal(`${da} (${a.id}): «turno» es true o false.`);
    if (!Array.isArray(a.cards)) return mal(`${da} (${a.id}): «cards» tiene que ser una lista (puede ir vacía).`); if (a.cards.length > TOPE.cards) return mal(`${da} (${a.id}): ${a.cards.length} cards, el tope es ${TOPE.cards}.`);
    const cards = [];
    for (const [j, c] of a.cards.entries()) {
      const dc = `${da} (${a.id}), card ${j + 1}`; if (!c || typeof c !== 'object' || Array.isArray(c)) return mal(`${dc}: tiene que ser un objeto.`);
      const s2 = Object.keys(c).find((k) => !['id', 'titulo', 'detalle', 'pregunta', 'opciones', 'modo', 'turno', ...Object.keys(CAMPOS)].includes(k)); if (s2) return mal(`${dc}: no conozco el campo «${s2}».`);
      if (typeof c.id !== 'string' || !ID.test(c.id)) return mal(`${dc}: el id va en minúsculas, números o guiones (hasta 40).`); if (ids.has(c.id)) return mal(`${dc}: el id «${c.id}» está repetido (tiene que ser único en todo el panel).`); ids.add(c.id);
      const x = { id: c.id };
      for (const [k, tope, opc] of [['titulo', TOPE.titulo, false], ['detalle', TOPE.detalle, true], ['pregunta', TOPE.pregunta, true], ...Object.entries(CAMPOS).map(([k, n]) => [k, n, true])]) { const r = texto(c[k], tope, `${dc} (${c.id}), ${k}`, opc); if (r.e) return mal(r.e); if (r.v) x[k] = r.v; }
      if (c.opciones != null) {
        if (!Array.isArray(c.opciones) || c.opciones.length > TOPE.opciones) return mal(`${dc} (${c.id}): «opciones» es una lista de hasta ${TOPE.opciones} textos.`);
        const o = []; for (const [k, v] of c.opciones.entries()) { const r = texto(v, TOPE.opcion, `${dc} (${c.id}), opción ${k + 1}`); if (r.e) return mal(r.e); o.push(r.v); } if (o.length) x.opciones = o;
      }
      if (c.modo != null) { if (!['una', 'varias'].includes(c.modo)) return mal(`${dc} (${c.id}): «modo» es "una" o "varias".`); if (x.opciones) x.modo = c.modo; }
      if (c.turno != null) { if (typeof c.turno !== 'boolean') return mal(`${dc} (${c.id}): «turno» es true o false.`); if (!c.turno) x.turno = false; }
      if (a.turno === false && c.turno !== true) x.turno = false;   // «turno: false»: se ve en el panel, pero no se decide en el turno (algo por grabar, por ejemplo). No cambia la huella
      cards.push(x);
    }
    areas.push({ id: a.id, titulo: t.v, cards });
  }
  return { panel: { areas } };
}
// «dir» (opcional): en la oficina de equipo, la carpeta de paneles de esa persona (personas/<id>/paneles); sin él, la de siempre.
export function guarda(con, panel, dir = PANELES) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); const f = path.join(dir, `${con}.json`), tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify({ publicado: sello(), ...panel }, null, 1)}\n`, { mode: 0o600 }); fs.renameSync(tmp, f);
}
// lo publicado, ya validado de nuevo (un archivo tocado a mano que no pasa se trata como si no hubiera panel)
export function publicado(con, dir = PANELES) {
  let t; try { t = fs.readFileSync(path.join(dir, `${con}.json`), 'utf8'); } catch { return null; }
  let j; try { j = JSON.parse(t); } catch { return null; } const r = valida(JSON.stringify({ areas: j?.areas }), con); return r.panel ? { publicado: typeof j.publicado === 'string' ? j.publicado : null, ...r.panel } : null;
}

// ---------- las respuestas: la última de cada card manda, y solo si la card no cambió de texto desde entonces
const extras = (c) => Object.keys(CAMPOS).filter((k) => c[k]).map((k) => [k, c[k]]);   // sin estos campos, la huella es la de siempre: lo ya contestado sigue contestado
export const huella = (c) => crypto.createHash('sha1').update(JSON.stringify([c.titulo, c.detalle ?? '', c.pregunta ?? '', c.opciones ?? [], ...extras(c)])).digest('hex').slice(0, 12);
export function respuestas(con, dir = PANELES) {
  const m = new Map(); let t = ''; try { t = fs.readFileSync(path.join(dir, 'respuestas.jsonl'), 'utf8'); } catch {}
  for (const l of t.split('\n')) { let o; try { o = JSON.parse(l); } catch { continue; } if (o?.con === con && typeof o.card === 'string') m.set(o.card, o); }
  return m;
}
export function anota(linea, dir = PANELES) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); const fd = fs.openSync(path.join(dir, 'respuestas.jsonl'), 'a', 0o600);
  try { if (fs.fstatSync(fd).mode & 0o077) fs.fchmodSync(fd, 0o600); fs.writeSync(fd, `${JSON.stringify(linea)}\n`); } finally { fs.closeSync(fd); }
  if (dir !== PANELES) acorta(path.join(dir, 'respuestas.jsonl'));   // en la oficina de una persona, chat.mjs también lee este archivo desde otro proceso: ahí queda entero
}
// pasado 1 MB quedan solo las que mandan: la última de cada card, y a lo más las 2.000 más nuevas
function acorta(f) {
  if (fs.statSync(f).size < 1048576) return; const m = new Map(); for (const l of fs.readFileSync(f, 'utf8').split('\n')) { let o; try { o = JSON.parse(l); } catch { continue; } const k = `${o?.con} ${o?.card}`; m.delete(k); m.set(k, l); }
  let L = [...m.values()].slice(-2000); while (L.join('\n').length > 524288) L = L.slice(Math.ceil(L.length / 4)); const t = `${f}.${process.pid}.tmp`; fs.writeFileSync(t, `${L.join('\n')}\n`, { mode: 0o600 }); fs.renameSync(t, f);
}
const corta = (s) => { const d = new Date(s); return Number.isNaN(+d) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
// «Descartar» no vuelve sola: aunque el agente la mande de nuevo, sigue descartada mientras diga lo mismo (huella). Si cambia, es otra pregunta.
// el panel con el estado de cada card: pendiente, respondida o después (vuelve a pendiente a las 3 horas); «Más info» la deja pendiente con «pidio»
export function conEstado(p, R) {
  return { ...p, areas: p.areas.map((a) => ({ ...a, cards: a.cards.map((c) => {
    const r = R.get(c.id); if (!r || r.huella !== huella(c) || (r.decision === 'despues' && Date.now() - Date.parse(r.cuando) > DESPUES)) return { ...c, estado: 'pendiente' };
    if (r.decision === 'masinfo') return { ...c, estado: 'pendiente', pidio: { cuando: r.cuando, hora: corta(r.cuando) } };
    return { ...c, estado: r.decision === 'despues' ? 'despues' : 'respondida', respuesta: { decision: r.decision, comentario: r.comentario ?? '', cuando: r.cuando, hora: corta(r.cuando) } };
  }) })) };
}

// ---------- el del agente de la marca, armado desde lo que ya espera su sí (las mismas tarjetas de Hoy y Operaciones, con sus decisiones de decisiones.jsonl)
export function delEstado(E) {
  const L = escritas(RUTAS.cards, (t) => filtra(t) !== t);   // lo que se escribió a mano para el turno manda sobre lo deducido
  const card = (x) => {
    const c = { id: x.id, titulo: x.titulo, origen: x.etiqueta }; const det = [x.detalle ?? x.gancho, x.falta].filter(Boolean).join(' · '); if (det) c.detalle = det.slice(0, TOPE.detalle);
    if (x.pregunta) c.pregunta = x.pregunta; if (x.opciones?.length) { c.opciones = x.opciones.map((o) => (typeof o === 'string' ? o : o.t)); c.modo = x.modo === 'una' ? 'una' : 'varias'; }
    for (const [k, n] of Object.entries(CAMPOS)) if (x.info?.[k] && filtra(x.info[k]) === x.info[k]) c[k] = x.info[k].slice(0, n); const mano = { ...escrita(L, c) }; if (c.opciones) delete mano.pregunta; if (!x.decidido && /^Ya tiene tu Dale/i.test(mano.siDale ?? '')) delete mano.siDale; Object.assign(c, mano); c.fichas = true; if (c.cuando && /^(?:Propuesta para el|Vence el) [^·.]*$/.test(c.detalle ?? '')) delete c.detalle;   // ya lo dice la ficha
    if (x.guion?.length) c.guion = x.guion.map((g) => (typeof g === 'string' ? filtra(g) : { t: g.t })); if (x.turno === false) { c.turno = false; delete c.siDale; delete c.pregunta; }
    if (E.piezas?.items?.[x.id]?.portada) c.portada = true;
    if (x.cerrado || x.listo) return { ...c, estado: 'respondida', respuesta: { decision: 'dale', comentario: '', hora: '' } };
    if (x.decidido) return { ...c, estado: x.decidido.decision === 'despues' ? 'despues' : 'respondida', respuesta: { decision: x.decidido.decision, comentario: x.decidido.comentario ?? '', hora: (x.decidido.hora ?? '').replace(/^hoy /, '') } };
    return { ...c, estado: 'pendiente' };
  };
  const areas = [['si', 'Espera tu sí', E.espera.items], ['reels', 'Reels', E.tarjetasReel], ['interesados', 'Interesados', E.interesados.items], ['ideas', 'Ideas', E.ideas.items], ['studio', 'Studio', E.studio.guiones.items.map((x) => ({ ...x, guion: x.guion ?? x.frases }))], ['grabar', 'Para grabar', (E.studio.grabar?.items ?? []).filter((x) => !x.listo && !(x.decidido && x.decidido.decision !== 'despues')).map((x) => ({ ...x, turno: false }))]]
    .map(([id, titulo, L]) => ({ id, titulo, cards: L.slice(0, TOPE.cards).map(card) })).filter((a) => a.cards.length);
  return { areas, armado: true, publicado: null };
}
// el de la marca armado desde el estado: sus cards pendientes también muestran si el dueño pidió más info (eso no va a decisiones.jsonl, que la daría por decidida)
export function conPedidos(p, R) {
  return { ...p, areas: p.areas.map((a) => ({ ...a, cards: a.cards.map((c) => { const r = R.get(c.id); return c.estado === 'pendiente' && r?.decision === 'masinfo' && r.huella === huella(c) ? { ...c, pidio: { cuando: r.cuando, hora: corta(r.cuando) } } : c; }) })) };
}
// para buscar la card que el dueño contestó
export function busca(p, id) { for (const a of p.areas) { const c = a.cards.find((x) => x.id === id); if (c) return { area: a, card: c }; } return null; }

// ---------- modo Grabar: un panel inventado, igual para todos
export function ejemplo(nombre = 'Tu agente') {
  const ahora = sello();
  return { publicado: ahora, ejemplo: true, nombre, areas: [
    { id: 'ventas', titulo: 'Ventas', cards: [
      { id: 'e1', titulo: 'Seguimiento a la propuesta del colegio', detalle: 'Pasaron 5 días sin respuesta. Tengo listo un mensaje corto que abre con un resultado.', pregunta: '¿Lo mando hoy?', formato: 'Mensaje', tuParte: 'Nada, solo tu sí', cuando: 'Hoy, 15:00', siDale: 'sale hoy, firmado por ti.', estado: 'pendiente' },
      { id: 'e2', titulo: 'Precio del taller de enero', pregunta: '¿Con cuál partimos?', opciones: ['Precio de lanzamiento', 'Precio normal'], modo: 'una', estado: 'pendiente' },
      { id: 'e3', titulo: 'Reunión del jueves', detalle: 'Confirmada a las 10:00.', estado: 'respondida', respuesta: { decision: 'dale', comentario: '', cuando: ahora, hora: ahora.slice(11, 16) } } ] },
    { id: 'contenido', titulo: 'Contenido', cards: [
      { id: 'e4', titulo: 'Reel del martes: la IA con peras y manzanas', detalle: 'Guion listo, 38 segundos.', pregunta: '¿Va ese guion?', formato: 'Animado con tu voz', tuParte: 'Grabas tu voz, 38 s', cuando: 'Mar 5, 09:00', siDale: 'paso al storyboard y te lo muestro.', resumen: 'Una abuela le pide a la IA la receta de siempre. La IA inventa un ingrediente. Ahí se entiende por qué hay que darle los datos.', estado: 'pendiente' },
      { id: 'e5', titulo: 'Carrusel de las 3 preguntas', pregunta: '¿Lo dejamos para la otra semana?', estado: 'pendiente' } ] },
    { id: 'operacion', titulo: 'Operación', cards: [
      { id: 'e6', titulo: 'Factura de diciembre', detalle: 'Lista para revisar.', pregunta: '¿La emito?', estado: 'pendiente' } ] },
  ] };
}
